/**
 * @file 分镜参考图服务
 * @description 生成任务下逐镜头分镜参考图（每个镜头一张参考图/首帧，合一）的查询、人工上传（校验大小与 PNG/JPEG/WebP 格式，写入存储后覆盖同一镜头记录为 user/succeeded）、删除（删除记录与存储中的图片）与读取，以及提交 AI 生成（同一镜头记录为 ai/pending、版本号加 1，按确定性 jobId 与提交时的分镜参考图模型标识投递 video-shot-reference 队列）。同一镜头只有一条记录，重新生成或上传都会覆盖，不保留历史；删除存储中的图片是不可恢复操作，调用方应确保已提交的渲染不再需要该图片。
 */
import { randomUUID } from 'crypto'
import { InjectQueue } from '@nestjs/bullmq'
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Queue } from 'bullmq'
import { Repository } from 'typeorm'
import {
  ErrorCode,
  ShotReferenceSource,
  ShotReferenceStatus,
  VideoClipSplitMode,
  type VideoShotReference,
  type VideoShotReferenceList,
  VIDEO_MAX_IMAGE_BYTES,
} from '@knowframe/shared'
import { API_PREFIX } from '@configs/app.constants'
import { DEFAULT_JOB_OPTIONS } from '@configs/queue.config'
import { JobName, QueueName } from '@enums/queue.enum'
import { BusinessException } from '@exceptions/business.exception'
import { STORAGE_PORT, type StoragePort } from '@integrations/storage/storage.port'
import { sha256 } from '@utils/hash.util'
import { readImageSize, sniffImage } from '@utils/image.util'
import { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoShotReferenceEntity } from '../entities/video-shot-reference.entity'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import type { StoredMedia } from '../studio/media.util'
import { toErrorMessage } from '../studio/video-studio.jobs'
import { type ClipImageRef, imageRefOf } from './clip-plan'
import { type ShotReferenceJobData, shotReferenceJobId, shotReferenceStorageKey } from './shot-reference.jobs'

/** multer 解析出的上传文件中本服务用到的部分 */
export interface UploadedShotReferenceImage {
  buffer: Buffer
  size: number
}

const validationFailed = (message: string): BusinessException =>
  new BusinessException(ErrorCode.VALIDATION_FAILED, message, HttpStatus.BAD_REQUEST)

function shotReferenceUrl(generationId: string, shotIndex: number): string {
  return `/${API_PREFIX}/video-generations/${generationId}/shot-references/${shotIndex}/image`
}

function toShotReference(entity: VideoShotReferenceEntity): VideoShotReference {
  return {
    id: entity.id,
    generationId: entity.generationId,
    shotIndex: entity.shotIndex,
    source: entity.source,
    status: entity.status,
    mediaUrl: entity.storageKey ? shotReferenceUrl(entity.generationId, entity.shotIndex) : null,
    error: entity.error,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  }
}

@Injectable()
export class ShotReferenceService {
  private readonly logger = new Logger(ShotReferenceService.name)

  constructor(
    @InjectRepository(VideoGenerationEntity)
    private readonly generationRepository: Repository<VideoGenerationEntity>,
    @InjectRepository(VideoShotReferenceEntity)
    private readonly referenceRepository: Repository<VideoShotReferenceEntity>,
    @InjectQueue(QueueName.VIDEO_SHOT_REFERENCE)
    private readonly queue: Queue<ShotReferenceJobData>,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly modelSettings: ModelRuntimeConfig,
  ) {}

  async list(id: string): Promise<VideoShotReferenceList> {
    await this.findOrFail(id)
    const rows = await this.referenceRepository.find({
      where: { generationId: id },
      order: { shotIndex: 'ASC' },
    })
    return rows.map(toShotReference)
  }

  async upload(
    id: string,
    shotIndex: number,
    image: UploadedShotReferenceImage | undefined,
  ): Promise<VideoShotReferenceList> {
    if (!image || image.size === 0) throw validationFailed('请上传图片')
    if (image.size > VIDEO_MAX_IMAGE_BYTES || image.buffer.length > VIDEO_MAX_IMAGE_BYTES) {
      throw validationFailed(`图片不能超过 ${VIDEO_MAX_IMAGE_BYTES / 1024 / 1024} MB`)
    }
    const sniffed = sniffImage(image.buffer)
    if (!sniffed) throw validationFailed('图片只支持 PNG、JPEG、WebP')
    if (!readImageSize(image.buffer)) {
      throw validationFailed('图片内容无法识别，请上传有效的 PNG、JPEG 或 WebP')
    }
    const generation = await this.findOrFail(id)
    this.assertPerShot(generation)
    this.assertShotIndex(generation, shotIndex)

    const storageKey = shotReferenceStorageKey(id, shotIndex, sniffed.extension)
    await this.storage.put({ key: storageKey, body: image.buffer, contentType: sniffed.contentType })
    const patch = {
      source: ShotReferenceSource.USER,
      status: ShotReferenceStatus.SUCCEEDED,
      round: null,
      storageKey,
      contentType: sniffed.contentType,
      sha256: sha256(image.buffer),
      engine: null,
      error: null,
    }
    const existing = await this.referenceRepository.findOne({ where: { generationId: id, shotIndex } })
    if (existing) {
      if (existing.storageKey && existing.storageKey !== storageKey)
        await this.storage.delete(existing.storageKey).catch(() => false)
      await this.referenceRepository.update({ id: existing.id }, patch)
    } else {
      await this.referenceRepository.insert({
        id: randomUUID(),
        generationId: id,
        shotIndex,
        ...patch,
      })
    }
    this.logger.log({ msg: '已上传分镜参考图', generationId: id, shotIndex })
    return this.list(id)
  }

  async remove(id: string, shotIndex: number): Promise<VideoShotReferenceList> {
    await this.findOrFail(id)
    const row = await this.referenceRepository.findOne({ where: { generationId: id, shotIndex } })
    if (!row) throw BusinessException.notFound('分镜参考图', String(shotIndex))
    await this.referenceRepository.delete({ id: row.id })
    if (row.storageKey) await this.storage.delete(row.storageKey).catch(() => false)
    this.logger.log({ msg: '已删除分镜参考图', generationId: id, shotIndex })
    return this.list(id)
  }

  async getImage(id: string, shotIndex: number): Promise<StoredMedia> {
    const row = await this.referenceRepository.findOne({ where: { generationId: id, shotIndex } })
    if (!row?.storageKey || !row.contentType) {
      throw BusinessException.notFound('分镜参考图', String(shotIndex))
    }
    const stat = await this.storage.stat(row.storageKey)
    if (!stat) throw BusinessException.notFound('分镜参考图', String(shotIndex))
    return { key: row.storageKey, contentType: row.contentType, size: stat.size }
  }

  async submitGenerate(id: string, shotIndex: number): Promise<VideoShotReferenceList> {
    const generation = await this.findOrFail(id)
    this.assertPerShot(generation)
    this.assertShotIndex(generation, shotIndex)
    const model = await this.modelSettings.shotReferenceViewModel()
    const existing = await this.referenceRepository.findOne({ where: { generationId: id, shotIndex } })
    const round = (existing?.round ?? 0) + 1
    const patch = {
      source: ShotReferenceSource.AI,
      status: ShotReferenceStatus.PENDING,
      round,
      storageKey: null,
      contentType: null,
      sha256: null,
      engine: null,
      error: null,
    }
    if (existing) {
      await this.referenceRepository.update({ id: existing.id }, patch)
    } else {
      await this.referenceRepository.insert({
        id: randomUUID(),
        generationId: id,
        shotIndex,
        ...patch,
      })
    }
    const jobId = shotReferenceJobId(id, shotIndex, round)
    try {
      await this.queue.add(
        JobName.SHOT_REFERENCE_GENERATE,
        { generationId: id, shotIndex, round, modelId: model.id },
        { ...DEFAULT_JOB_OPTIONS, jobId },
      )
    } catch (error) {
      await this.referenceRepository.update(
        { generationId: id, shotIndex, status: ShotReferenceStatus.PENDING },
        { status: ShotReferenceStatus.FAILED, error: toErrorMessage(error, '下发任务失败：') },
      )
      throw error
    }
    this.logger.log({ msg: '已提交分镜参考图生成', generationId: id, shotIndex, round, jobId })
    return this.list(id)
  }

  /** 渲染时的分镜参考图：只给出已生成成功镜头的存储位置与内容哈希，进入镜头生成快照 */
  async succeededShotReferences(
    generation: VideoGenerationEntity,
  ): Promise<Record<number, ClipImageRef>> {
    const rows = await this.referenceRepository.find({
      where: { generationId: generation.id, status: ShotReferenceStatus.SUCCEEDED },
    })
    const refs: Record<number, ClipImageRef> = {}
    for (const row of rows) {
      if (!row.storageKey) continue
      const ref = imageRefOf(row.storageKey, row.sha256)
      if (!ref) throw new Error(`分镜参考图信息不完整：${row.id}`)
      refs[row.shotIndex] = ref
    }
    return refs
  }

  private async findOrFail(id: string): Promise<VideoGenerationEntity> {
    const generation = await this.generationRepository.findOne({ where: { id } })
    if (!generation) throw BusinessException.notFound('生成任务', id)
    return generation
  }

  private assertPerShot(generation: VideoGenerationEntity): void {
    if ((generation.clipSplitMode ?? VideoClipSplitMode.PER_SHOT) === VideoClipSplitMode.SINGLE) {
      throw BusinessException.invalidState('整段一次生成不提供分镜参考图')
    }
  }

  private assertShotIndex(generation: VideoGenerationEntity, shotIndex: number): void {
    if (
      !Number.isInteger(shotIndex) ||
      shotIndex < 0 ||
      shotIndex >= generation.shots.length
    ) {
      throw validationFailed('镜头序号无效，请在其当前脚本的镜头中选择')
    }
  }
}