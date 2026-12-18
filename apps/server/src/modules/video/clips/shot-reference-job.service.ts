/**
 * @file 分镜参考图生成执行服务
 * @description 执行 video-shot-reference 队列任务：只处理该镜头版本号仍与任务一致的生成任务，过期任务把本轮未完成项标记失败后跳过；读取当前分镜画面与字幕、出场角色的已确认设定图（只确定长相与服装）、上一分镜已生成成功的参考图（画面衔接）与任务视频风格提示词，调用云端图像模型生成一张分镜参考图/首帧，校验后写入存储并用条件更新登记为成功。生成失败标记失败并把错误抛给队列重试。
 */
import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import { ProductViewStatus, ShotReferenceStatus } from '@knowframe/shared'
import type { Env } from '@configs/env.config'
import { IMAGE_GEN_PORT, type ImageGenPort } from '@integrations/image-gen/image-gen.port'
import type { ImageAsset } from '@integrations/integration.types'
import { STORAGE_PORT, type StoragePort } from '@integrations/storage/storage.port'
import { sha256 } from '@utils/hash.util'
import { sniffImage } from '@utils/image.util'
import { toErrorMessage } from '../studio/video-studio.jobs'
import { readStoredImage } from '../views/product-view.jobs'
import { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoProductViewEntity } from '../entities/video-product-view.entity'
import { VideoShotReferenceEntity } from '../entities/video-shot-reference.entity'
import {
  type ShotReferenceJobData,
  type ShotReferenceJobResult,
  shotReferenceStorageKey,
} from './shot-reference.jobs'

const UNFINISHED = In([ShotReferenceStatus.PENDING, ShotReferenceStatus.RUNNING])

@Injectable()
export class ShotReferenceJobService {
  private readonly logger = new Logger(ShotReferenceJobService.name)
  private readonly timeoutMs: number

  constructor(
    @InjectRepository(VideoGenerationEntity)
    private readonly generationRepository: Repository<VideoGenerationEntity>,
    @InjectRepository(VideoShotReferenceEntity)
    private readonly referenceRepository: Repository<VideoShotReferenceEntity>,
    @InjectRepository(VideoProductViewEntity)
    private readonly viewRepository: Repository<VideoProductViewEntity>,
    @Inject(IMAGE_GEN_PORT) private readonly imageGen: ImageGenPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    config: ConfigService<Env, true>,
  ) {
    this.timeoutMs = config.get('PRODUCT_VIEW_TIMEOUT_MS', { infer: true })
  }

  async run(data: ShotReferenceJobData, jobId: string): Promise<ShotReferenceJobResult> {
    const { generationId, shotIndex, round } = data
    const skipped: ShotReferenceJobResult = { generationId, skipped: true }
    const generation = await this.generationRepository.findOne({ where: { id: generationId } })
    if (!generation) return skipped
    if ((await this.latestRound(generationId, shotIndex)) > round) {
      this.logger.warn({ msg: '跳过过期的分镜参考图任务', generationId, shotIndex, round })
      await this.failUnfinished(generationId, shotIndex, round, '已被新的分镜参考图操作取代')
      return skipped
    }
    const shot = generation.shots[shotIndex]
    if (!shot) {
      this.logger.warn({ msg: '镜头已不存在，跳过分镜参考图任务', generationId, shotIndex, round })
      await this.failUnfinished(generationId, shotIndex, round, '镜头已不存在')
      return skipped
    }
    const item = await this.referenceRepository.findOne({
      where: { generationId, shotIndex, round, status: UNFINISHED },
    })
    if (!item) return skipped
    await this.referenceRepository.update(
      { id: item.id, status: ShotReferenceStatus.PENDING },
      { status: ShotReferenceStatus.RUNNING },
    )

    try {
      const result = await this.imageGen.generateShotReference({
        idempotencyKey: jobId,
        ...(data.modelId ? { modelId: data.modelId } : {}),
        shotDescription: [shot.visual.trim(), shot.caption.trim()].filter(Boolean).join('\n'),
        characterSheets: await this.loadCharacterSheets(generation, shot.characterNames),
        previousReference: await this.loadPreviousReference(generationId, shotIndex),
        stylePrompt: generation.videoPrompt ?? undefined,
        timeoutMs: this.timeoutMs,
      })
      await this.storeImage(item, result.image, result.engine)
      this.logger.log({
        msg: '分镜参考图生成完成',
        generationId,
        shotIndex,
        round,
        engine: result.engine,
        durationMs: result.durationMs,
      })
    } catch (error) {
      this.logger.error({
        msg: '分镜参考图生成失败',
        generationId,
        shotIndex,
        round,
        reason: toErrorMessage(error),
      })
      await this.failUnfinished(generationId, shotIndex, round, toErrorMessage(error))
      throw error
    }
    return { generationId, skipped: false }
  }

  /** 出场角色的已确认设定图；角色名缺失或设定图未生成成功时跳过该角色，只确定长相与服装 */
  private async loadCharacterSheets(
    generation: VideoGenerationEntity,
    characterNames: readonly string[] | null | undefined,
  ): Promise<ImageAsset[]> {
    const confirmed = generation.productViewsConfirmedIds ?? {}
    const sheets: ImageAsset[] = []
    for (const name of characterNames ?? []) {
      const viewId = confirmed[name]
      if (!viewId) continue
      const view = await this.viewRepository.findOne({
        where: { id: viewId, generationId: generation.id },
      })
      if (!view?.storageKey || view.status !== ProductViewStatus.SUCCEEDED) continue
      sheets.push(await readStoredImage(this.storage, view.storageKey))
    }
    return sheets
  }

  private async loadPreviousReference(
    generationId: string,
    shotIndex: number,
  ): Promise<ImageAsset | undefined> {
    if (shotIndex <= 0) return undefined
    const rows = await this.referenceRepository.find({
      where: { generationId, shotIndex: shotIndex - 1, status: ShotReferenceStatus.SUCCEEDED },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 1,
    })
    const previous = rows[0]
    return previous?.storageKey ? readStoredImage(this.storage, previous.storageKey) : undefined
  }

  private async storeImage(
    item: VideoShotReferenceEntity,
    image: ImageAsset,
    engine: string,
  ): Promise<void> {
    const sniffed = sniffImage(image.bytes)
    if (!sniffed) {
      await this.referenceRepository.update(
        { id: item.id, status: UNFINISHED },
        {
          status: ShotReferenceStatus.FAILED,
          error: '图像模型返回的文件不是 PNG、JPEG 或 WebP 图片',
        },
      )
      return
    }
    const storageKey = shotReferenceStorageKey(item.generationId, item.shotIndex, sniffed.extension)
    await this.storage.put({ key: storageKey, body: image.bytes, contentType: sniffed.contentType })
    await this.referenceRepository.update(
      { id: item.id, status: UNFINISHED },
      {
        status: ShotReferenceStatus.SUCCEEDED,
        storageKey,
        contentType: sniffed.contentType,
        sha256: sha256(image.bytes),
        engine,
        error: null,
      },
    )
  }

  private async latestRound(generationId: string, shotIndex: number): Promise<number> {
    const rows = await this.referenceRepository.find({ where: { generationId, shotIndex } })
    return rows.reduce((max, row) => Math.max(max, row.round ?? 0), 0)
  }

  private async failUnfinished(
    generationId: string,
    shotIndex: number,
    round: number,
    error: string,
  ): Promise<void> {
    try {
      await this.referenceRepository.update(
        { generationId, shotIndex, round, status: UNFINISHED },
        { status: ShotReferenceStatus.FAILED, error },
      )
    } catch (bookkeeping) {
      this.logger.error({
        msg: '记录分镜参考图失败状态时出错',
        generationId,
        shotIndex,
        reason: toErrorMessage(bookkeeping),
      })
    }
  }
}