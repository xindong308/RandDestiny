/**
 * @file 角色设定图生成执行服务
 * @description 执行 video-product-views 队列任务：只处理版本号仍与任务一致的生成任务，过期任务把本轮未完成的设定图标记失败后跳过；按角色逐个生成——读取用户图片与该角色当前选用的设定图（有修改意见时在其基础上调整），调用云端图像模型生成一张角色设定图，校验后写入存储并登记，成功后把该角色合并进当前选用（带版本号条件）。任一角色失败把本轮剩余未完成的设定图标记失败，再把错误抛给队列。
 */
import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import { ProductViewStatus } from '@knowframe/shared'
import type { Env } from '@configs/env.config'
import { IMAGE_GEN_PORT, type ImageGenPort } from '@integrations/image-gen/image-gen.port'
import type { ImageAsset } from '@integrations/integration.types'
import { STORAGE_PORT, type StoragePort } from '@integrations/storage/storage.port'
import { sha256 } from '@utils/hash.util'
import { sniffImage } from '@utils/image.util'
import { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoProductViewEntity } from '../entities/video-product-view.entity'
import { toErrorMessage } from '../studio/video-studio.jobs'
import {
  characterDescriptionOf,
  PRODUCT_SHEET_VIEW,
  type ProductViewJobData,
  type ProductViewJobResult,
  productViewStorageKey,
  readStoredImage,
} from './product-view.jobs'

const UNFINISHED = In([ProductViewStatus.PENDING, ProductViewStatus.RUNNING])

@Injectable()
export class ProductViewJobService {
  private readonly logger = new Logger(ProductViewJobService.name)
  private readonly timeoutMs: number

  constructor(
    @InjectRepository(VideoGenerationEntity)
    private readonly generationRepository: Repository<VideoGenerationEntity>,
    @InjectRepository(VideoProductViewEntity)
    private readonly viewRepository: Repository<VideoProductViewEntity>,
    @Inject(IMAGE_GEN_PORT) private readonly imageGen: ImageGenPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    config: ConfigService<Env, true>,
  ) {
    this.timeoutMs = config.get('PRODUCT_VIEW_TIMEOUT_MS', { infer: true })
  }

  async run(data: ProductViewJobData, jobId: string): Promise<ProductViewJobResult> {
    const { generationId, round } = data
    const skipped: ProductViewJobResult = { generationId, skipped: true, sheetCount: 0 }
    const generation = await this.generationRepository.findOne({ where: { id: generationId } })
    if (!generation || generation.productViewRound !== round) {
      this.logger.warn({ msg: '跳过过期的角色设定图任务', generationId, round })
      await this.failUnfinished(generationId, round, '已被新的角色设定图操作取代')
      return skipped
    }
    const items = await this.viewRepository.find({
      where: { generationId, round, view: PRODUCT_SHEET_VIEW, status: UNFINISHED },
      order: { createdAt: 'ASC', id: 'ASC' },
    })
    if (!items.length) return skipped
    await this.viewRepository.update(
      { generationId, round, status: ProductViewStatus.PENDING },
      { status: ProductViewStatus.RUNNING },
    )

    let stored = 0
    for (const item of items) {
      try {
        const result = await this.imageGen.generateCharacterSheet({
          idempotencyKey: `${jobId}-${item.characterName}`,
          ...(data.modelId ? { modelId: data.modelId } : {}),
          productDescription: characterDescriptionOf(generation, item.characterName),
          productImage: generation.imageKey
            ? await readStoredImage(this.storage, generation.imageKey)
            : undefined,
          previousSheet: await this.loadPreviousSheet(generation, item.characterName),
          note: item.note ?? undefined,
          timeoutMs: this.timeoutMs,
        })
        const saved = await this.storeImage(item, result.image, result.engine)
        if (saved) {
          await this.selectView(generation.id, round, item.characterName, item.id)
          stored += 1
        }
        this.logger.log({
          msg: '角色设定图生成完成',
          generationId,
          round,
          characterName: item.characterName,
          engine: result.engine,
          durationMs: result.durationMs,
          stored: saved,
        })
      } catch (error) {
        this.logger.error({
          msg: '角色设定图生成失败',
          generationId,
          round,
          characterName: item.characterName,
          reason: toErrorMessage(error),
        })
        await this.failUnfinished(generationId, round, toErrorMessage(error))
        throw error
      }
    }
    return { generationId, skipped: false, sheetCount: stored }
  }

  /** 该角色当前选用的设定图交给 Agent，修改意见是针对它提出的 */
  private async loadPreviousSheet(
    generation: VideoGenerationEntity,
    characterName: string,
  ): Promise<ImageAsset | undefined> {
    const itemId = generation.productViewIds?.[characterName]
    if (!itemId) return undefined
    const item = await this.viewRepository.findOne({
      where: { id: itemId, generationId: generation.id },
    })
    return item?.storageKey ? readStoredImage(this.storage, item.storageKey) : undefined
  }

  /** 生成成功后把该角色合并进当前选用；角色已不在脚本中或版本号已变化时只记录日志，保留已生成的图 */
  private async selectView(
    generationId: string,
    round: number,
    characterName: string,
    itemId: string,
  ): Promise<void> {
    const generation = await this.generationRepository.findOne({ where: { id: generationId } })
    if (!generation || generation.productViewRound !== round) return
    if (!generation.characters.some(character => character.name === characterName)) {
      this.logger.warn({
        msg: '角色已不在当前脚本中，跳过选用',
        generationId,
        round,
        characterName,
      })
      return
    }
    await this.generationRepository.update(
      { id: generationId, productViewRound: round },
      { productViewIds: { ...generation.productViewIds, [characterName]: itemId } },
    )
  }

  private async storeImage(
    item: VideoProductViewEntity,
    image: ImageAsset,
    engine: string,
  ): Promise<boolean> {
    const sniffed = sniffImage(image.bytes)
    if (!sniffed) {
      await this.viewRepository.update(
        { id: item.id, status: UNFINISHED },
        {
          status: ProductViewStatus.FAILED,
          error: '图像模型返回的文件不是 PNG、JPEG 或 WebP 图片',
        },
      )
      return false
    }
    const storageKey = productViewStorageKey(item.generationId, item.id, sniffed.extension)
    await this.storage.put({ key: storageKey, body: image.bytes, contentType: sniffed.contentType })
    const update = await this.viewRepository.update(
      { id: item.id, status: UNFINISHED },
      {
        status: ProductViewStatus.SUCCEEDED,
        storageKey,
        contentType: sniffed.contentType,
        sha256: sha256(image.bytes),
        engine,
        error: null,
      },
    )
    return Boolean(update.affected)
  }

  private async failUnfinished(generationId: string, round: number, error: string): Promise<void> {
    try {
      await this.viewRepository.update(
        { generationId, round, status: UNFINISHED },
        { status: ProductViewStatus.FAILED, error },
      )
    } catch (bookkeeping) {
      this.logger.error({
        msg: '记录角色设定图失败状态时出错',
        generationId,
        reason: toErrorMessage(bookkeeping),
      })
    }
  }
}
