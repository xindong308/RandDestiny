/**
 * @file 分镜参考图服务
 * @description 生成任务下逐镜头分镜参考图（每个镜头首帧最多 1 张、参考图若干，合计最多 3 张）的查询、人工上传（校验大小与 PNG/JPEG/WebP 格式，写入存储后新增一条 user/succeeded 记录）、删除（删除记录与存储中的图片）与读取，以及提交 AI 生成（新增一条 ai/pending 记录、该镜头版本号加 1，按确定性 jobId 与提交时的分镜参考图模型标识投递 video-shot-reference 队列）。每张图一条记录、不互相覆盖、不保留覆盖历史；删除存储中的图片是不可恢复操作，调用方应确保已提交的渲染不再需要该图片。
 */
import { randomUUID } from 'crypto'
import { InjectQueue } from '@nestjs/bullmq'
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Queue } from 'bullmq'
import { Repository } from 'typeorm'
import {
  ErrorCode,
  ShotReferenceRole,
  ShotReferenceSource,
  ShotReferenceStatus,
  VideoClipSplitMode,
  type VideoShotReference,
  type VideoShotReferenceList,
  VIDEO_MAX_IMAGE_BYTES,
  VIDEO_MAX_SHOT_REFERENCES,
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
import { imageRefOf } from './clip-plan'
import { type ShotReferenceImages } from './clip-plan'
import { type ShotReferenceJobData, shotReferenceJobId, shotReferenceStorageKey } from './shot-reference.jobs'

/** multer 解析出的上传文件中本服务用到的部分 */
export interface UploadedShotReferenceImage {
  buffer: Buffer
  size: number
}

const validationFailed = (message: string): BusinessException =>
  new BusinessException(ErrorCode.VALIDATION_FAILED, message, HttpStatus.BAD_REQUEST)

function shotReferenceUrl(generationId: string, referenceId: string): string {
  return `/${API_PREFIX}/video-generations/${generationId}/shot-references/${referenceId}/image`
}

function toShotReference(entity: VideoShotReferenceEntity): VideoShotReference {
  return {
    id: entity.id,
    generationId: entity.generationId,
    shotIndex: entity.shotIndex,
    role: entity.role,
    source: entity.source,
    status: entity.status,
    mediaUrl: entity.storageKey
      ? shotReferenceUrl(entity.generationId, entity.id)
      : null,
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
      order: { shotIndex: 'ASC', createdAt: 'ASC', id: 'ASC' },
    })
    return rows.map(toShotReference)
  }

  async upload(
    id: string,
    shotIndex: number,
    role: ShotReferenceRole,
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
    await this.assertCanAdd(id, shotIndex, role)

    const referenceId = randomUUID()
    const storageKey = shotReferenceStorageKey(id, shotIndex, role, referenceId, sniffed.extension)
    await this.storage.put({ key: storageKey, body: image.buffer, contentType: sniffed.contentType })
    await this.referenceRepository.insert({
      id: referenceId,
      generationId: id,
      shotIndex,
      role,
      source: ShotReferenceSource.USER,
      status: ShotReferenceStatus.SUCCEEDED,
      round: null,
      storageKey,
      contentType: sniffed.contentType,
      sha256: sha256(image.buffer),
      engine: null,
      error: null,
    })
    this.logger.log({ msg: '已上传分镜参考图', generationId: id, shotIndex, role, referenceId })
    return this.list(id)
  }

  async remove(id: string, referenceId: string): Promise<VideoShotReferenceList> {
    await this.findOrFail(id)
    const row = await this.referenceRepository.findOne({
      where: { id: referenceId, generationId: id },
    })
    if (!row) throw BusinessException.notFound('分镜参考图', referenceId)
    await this.referenceRepository.delete({ id: row.id })
    if (row.storageKey) await this.storage.delete(row.storageKey).catch(() => false)
    this.logger.log({
      msg: '已删除分镜参考图',
      generationId: id,
      shotIndex: row.shotIndex,
      role: row.role,
      referenceId,
    })
    return this.list(id)
  }

  async getImage(id: string, referenceId: string): Promise<StoredMedia> {
    const row = await this.referenceRepository.findOne({
      where: { id: referenceId, generationId: id },
    })
    if (!row?.storageKey || !row.contentType) {
      throw BusinessException.notFound('分镜参考图', referenceId)
    }
    const stat = await this.storage.stat(row.storageKey)
    if (!stat) throw BusinessException.notFound('分镜参考图', referenceId)
    return { key: row.storageKey, contentType: row.contentType, size: stat.size }
  }

  async submitGenerate(id: string, shotIndex: number, role: ShotReferenceRole): Promise<VideoShotReferenceList> {
    const generation = await this.findOrFail(id)
    this.assertPerShot(generation)
    this.assertShotIndex(generation, shotIndex)
    await this.assertCanAdd(id, shotIndex, role)
    const model = await this.modelSettings.shotReferenceViewModel()
    const round = (await this.latestRound(id, shotIndex)) + 1
    const referenceId = randomUUID()
    await this.referenceRepository.insert({
      id: referenceId,
      generationId: id,
      shotIndex,
      role,
      source: ShotReferenceSource.AI,
      status: ShotReferenceStatus.PENDING,
      round,
      storageKey: null,
      contentType: null,
      sha256: null,
      engine: null,
      error: null,
    })
    const jobId = shotReferenceJobId(id, shotIndex, round)
    try {
      await this.queue.add(
        JobName.SHOT_REFERENCE_GENERATE,
        { generationId: id, shotIndex, referenceId, round, role, modelId: model.id },
        { ...DEFAULT_JOB_OPTIONS, jobId },
      )
    } catch (error) {
      await this.referenceRepository.update(
        { id: referenceId, status: ShotReferenceStatus.PENDING },
        { status: ShotReferenceStatus.FAILED, error: toErrorMessage(error, '下发任务失败：') },
      )
      throw error
    }
    this.logger.log({
      msg: '已提交分镜参考图生成',
      generationId: id,
      shotIndex,
      referenceId,
      role,
      round,
      jobId,
    })
    return this.list(id)
  }

  /** 渲染时的分镜参考图：只给出已生成成功镜头的首帧与参考图存储位置与内容哈希，进入镜头生成快照 */
  async succeededShotImages(generation: VideoGenerationEntity): Promise<Record<number, ShotReferenceImages>> {
    const rows = await this.referenceRepository.find({
      where: { generationId: generation.id, status: ShotReferenceStatus.SUCCEEDED },
      order: { shotIndex: 'ASC', createdAt: 'ASC', id: 'ASC' },
    })
    const images: Record<number, ShotReferenceImages> = {}
    for (const row of rows) {
      if (!row.storageKey) continue
      const ref = imageRefOf(row.storageKey, row.sha256)
      if (!ref) throw new Error(`分镜参考图信息不完整：${row.id}`)
      const entry = (images[row.shotIndex] ??= { references: [] })
      if (row.role === ShotReferenceRole.FIRST_FRAME) entry.firstFrame = ref
      else entry.references.push(ref)
    }
    return images
  }

  /** 写入前校验：每镜头最多 3 张、首帧最多 1 张 */
  private async assertCanAdd(
    generationId: string,
    shotIndex: number,
    role: ShotReferenceRole,
  ): Promise<void> {
    const total = await this.referenceRepository.count({ where: { generationId, shotIndex } })
    if (total >= VIDEO_MAX_SHOT_REFERENCES) {
      throw validationFailed(
        `该分镜最多 ${VIDEO_MAX_SHOT_REFERENCES} 张参考图/首帧，请先删除不需要的图片`,
      )
    }
    if (role === ShotReferenceRole.FIRST_FRAME) {
      const firstFrames = await this.referenceRepository.count({
        where: { generationId, shotIndex, role },
      })
      if (firstFrames >= 1) throw validationFailed('该分镜已有一张首帧图')
    }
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

  private async latestRound(generationId: string, shotIndex: number): Promise<number> {
    const rows = await this.referenceRepository.find({ where: { generationId, shotIndex } })
    return rows.reduce((max, row) => Math.max(max, row.round ?? 0), 0)
  }
}