/**
 * @file 角色设定图服务
 * @description 生成任务下角色设定图（每个剧情角色一张外观设定图）的查询、生成 / 重新生成（只为缺图或指定的角色各生成一张，可附修改意见）、人工上传、切换历史版本与人工确认，以及供渲染与审核读取已确认的角色设定图。脚本完成后不自动生图，由用户选择上传或生成；每次改动都带版本号做条件更新并把版本号加 1，防止并发覆盖；生成先登记待生成的设定图、提交版本号，再按确定性 jobId 与提交时的图像模型标识投递 video-product-views 队列；生成执行中不允许上传、切换或再次生成。缺图与确认都以「选用记录存在且生成成功」为准，重写脚本后旧角色不再参与判定与选用。确认后选用的设定图变化会自动退回未确认。
 */
import { randomUUID } from 'crypto'
import { InjectQueue } from '@nestjs/bullmq'
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Queue } from 'bullmq'
import { Repository, In } from 'typeorm'
import {
  ErrorCode,
  type GenerateProductViewsRequest,
  PRODUCT_VIEW_HISTORY_LIMIT,
  type ProductViewSet,
  ProductViewSource,
  ProductViewStatus,
  VIDEO_MAX_CHARACTER_NAME,
  VIDEO_MAX_IMAGE_BYTES,
  type VideoCharacter,
} from '@knowframe/shared'
import { DEFAULT_JOB_OPTIONS } from '@configs/queue.config'
import { JobName, QueueName } from '@enums/queue.enum'
import { BusinessException } from '@exceptions/business.exception'
import { STORAGE_PORT, type StoragePort } from '@integrations/storage/storage.port'
import { sha256 } from '@utils/hash.util'
import { sniffImage } from '@utils/image.util'
import { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoProductViewEntity } from '../entities/video-product-view.entity'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import { type ClipImageRef, imageRefOf } from '../clips/clip-plan'
import type { StoredMedia } from '../studio/media.util'
import { LIVE_JOB_STATES, toErrorMessage } from '../studio/video-studio.jobs'
import {
  isProductViewsConfirmed,
  PRODUCT_SHEET_VIEW,
  type ProductViewIds,
  type ProductViewJobData,
  productViewJobId,
  productViewStorageKey,
} from './product-view.jobs'
import { toProductViewSet, productViewImageUrl } from './product-view.mapper'

/** multer 解析出的上传文件中本服务用到的部分 */
export interface UploadedViewImage {
  buffer: Buffer
  size: number
}

const validationFailed = (message: string): BusinessException =>
  new BusinessException(ErrorCode.VALIDATION_FAILED, message, HttpStatus.BAD_REQUEST)

const CONFLICT_MESSAGE = '角色设定图已被其他请求修改，请刷新后重试'

/** 只保留当前脚本角色的选用：重写脚本后已不存在的角色名不再参与缺图判定、确认或写入 */
function viewIdsOf(generation: VideoGenerationEntity): ProductViewIds {
  const ids = generation.productViewIds ?? {}
  const names = new Set(generation.characters.map(character => character.name))
  return Object.fromEntries(
    Object.entries(ids).filter(
      ([name, id]) =>
        Boolean(id) && names.has(name) && name !== 'front' && name !== 'side' && name !== 'back',
    ),
  )
}

/** 当前选用中不在历史记录里的 id（最近一次选用超出查询窗口），需要补查 */
function missingIds(ids: ProductViewIds, history: VideoProductViewEntity[]): string[] {
  return Object.values(ids).filter(
    (id): id is string => Boolean(id) && !history.some(item => item.id === id),
  )
}

@Injectable()
export class ProductViewService {
  private readonly logger = new Logger(ProductViewService.name)

  constructor(
    @InjectRepository(VideoGenerationEntity)
    private readonly generationRepository: Repository<VideoGenerationEntity>,
    @InjectRepository(VideoProductViewEntity)
    private readonly viewRepository: Repository<VideoProductViewEntity>,
    @InjectQueue(QueueName.VIDEO_PRODUCT_VIEWS)
    private readonly queue: Queue<ProductViewJobData>,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly modelSettings: ModelRuntimeConfig,
  ) {}

  async getSet(id: string): Promise<ProductViewSet> {
    const generation = await this.findOrFail(id)
    const history = await this.viewRepository.find({
      where: { generationId: id, view: PRODUCT_SHEET_VIEW },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: PRODUCT_VIEW_HISTORY_LIMIT,
    })
    const currentIds = viewIdsOf(generation)
    const missing = missingIds(currentIds, history)
    const extra = missing.length
      ? await this.viewRepository.find({ where: { generationId: id, id: In(missing) } })
      : []
    const items = [...history, ...extra]
    return toProductViewSet(generation, items, await this.isRunning(generation))
  }

  /**
   * 生成或重新生成设定图：指定角色时只重画这些角色，省略时只补还没有设定图的角色；
   * 执行中返回 409，有修改意见时模型在当前选用的设定图基础上调整。
   */
  async generate(id: string, input: GenerateProductViewsRequest): Promise<ProductViewSet> {
    const generation = await this.findOrFail(id)
    await this.assertIdle(generation)
    if (!generation.characters.length) {
      throw BusinessException.invalidState('脚本还没有产出角色，无法生成角色设定图')
    }
    const targets = await this.targetsOf(generation, input.characterNames)
    if (!targets.length) {
      throw validationFailed('所有角色都已有设定图，可直接确认或单独重新生成某个角色')
    }
    await this.submit(generation, input.note || null, targets)
    return this.getSet(id)
  }

  /** 人工上传图片作为某个角色的设定图，立即选用 */
  async upload(
    id: string,
    image: UploadedViewImage | undefined,
    characterName: string,
  ): Promise<ProductViewSet> {
    if (!image || image.size === 0) throw validationFailed('请上传图片')
    if (!characterName || characterName.length > VIDEO_MAX_CHARACTER_NAME) {
      throw validationFailed('请提供要替换设定图的角色名')
    }
    if (image.size > VIDEO_MAX_IMAGE_BYTES || image.buffer.length > VIDEO_MAX_IMAGE_BYTES) {
      throw validationFailed(`图片不能超过 ${VIDEO_MAX_IMAGE_BYTES / 1024 / 1024} MB`)
    }
    const sniffed = sniffImage(image.buffer)
    if (!sniffed) throw validationFailed('图片只支持 PNG、JPEG、WebP')
    const generation = await this.findOrFail(id)
    await this.assertIdle(generation, '本轮设定图正在生成，请稍后再上传')
    if (!generation.characters.some(character => character.name === characterName)) {
      throw validationFailed('角色不在当前脚本的角色列表中')
    }

    const itemId = randomUUID()
    const storageKey = productViewStorageKey(id, itemId, sniffed.extension)
    await this.storage.put({
      key: storageKey,
      body: image.buffer,
      contentType: sniffed.contentType,
    })
    await this.viewRepository.insert({
      id: itemId,
      generationId: id,
      characterName,
      view: PRODUCT_SHEET_VIEW,
      source: ProductViewSource.UPLOADED,
      round: null,
      status: ProductViewStatus.SUCCEEDED,
      storageKey,
      contentType: sniffed.contentType,
      sha256: sha256(image.buffer),
      note: null,
      engine: null,
      error: null,
    })
    await this.bump(generation, { ...viewIdsOf(generation), [characterName]: itemId })
    this.logger.log({ msg: '已上传角色设定图', generationId: id, characterName, itemId })
    return this.getSet(id)
  }

  /** 切换为一张已生成成功的历史版本（按该版本所属角色选用） */
  async select(id: string, viewId: string): Promise<ProductViewSet> {
    const generation = await this.findOrFail(id)
    await this.assertIdle(generation)
    const item = await this.viewRepository.findOne({
      where: { id: viewId, generationId: id, view: PRODUCT_SHEET_VIEW },
    })
    if (!item) throw BusinessException.notFound('角色设定图', viewId)
    if (!generation.characters.some(character => character.name === item.characterName)) {
      throw BusinessException.notFound('角色设定图', viewId)
    }
    if (item.status !== ProductViewStatus.SUCCEEDED || !item.storageKey) {
      throw BusinessException.invalidState('只能选用已生成成功的设定图')
    }
    if (viewIdsOf(generation)[item.characterName] !== viewId) {
      await this.bump(generation, { ...viewIdsOf(generation), [item.characterName]: viewId })
    }
    return this.getSet(id)
  }

  /** 确认全部角色的当前选用；缺少任一角色或生成在执行时不可确认，确认时把选用收敛到当前脚本的角色 */
  async confirm(id: string): Promise<ProductViewSet> {
    const generation = await this.findOrFail(id)
    await this.assertIdle(generation)
    const ids = viewIdsOf(generation)
    const ready =
      isProductViewsConfirmed(generation.characters, ids, ids) &&
      (await this.allReady(generation.id, ids))
    if (!ready) throw BusinessException.invalidState('请先为每个角色生成或上传设定图')
    // 回填每个角色已确认设定图的展示地址，前端任务详情直接可看
    const characters = generation.characters.map(character => ({
      ...character,
      imageUrl: ids[character.name]
        ? productViewImageUrl(id, ids[character.name] as string)
        : (character.imageUrl ?? null),
    }))
    const result = await this.generationRepository.update(
      { id, productViewRound: generation.productViewRound },
      {
        productViewIds: ids,
        productViewsConfirmedIds: ids,
        productViewsConfirmedAt: new Date(),
        characters,
      },
    )
    if (!result.affected) throw BusinessException.invalidState(CONFLICT_MESSAGE)
    this.logger.log({ msg: '已确认角色设定图', generationId: id, characters: Object.keys(ids) })
    return this.getSet(id)
  }

  async getImage(id: string, itemId: string): Promise<StoredMedia> {
    const item = await this.viewRepository.findOne({ where: { id: itemId, generationId: id } })
    if (!item?.storageKey || !item.contentType) {
      throw BusinessException.notFound('角色设定图', itemId)
    }
    const stat = await this.storage.stat(item.storageKey)
    if (!stat) throw BusinessException.notFound('角色设定图', itemId)
    return { key: item.storageKey, contentType: item.contentType, size: stat.size }
  }

  /**
   * 确认时选用的角色设定图：只给出存储位置与内容哈希，进入镜头生成快照。
   * 全部角色确认后才返回；未确认或角色有缺失时抛出错误。
   */
  async confirmedCharacterViews(
    generation: VideoGenerationEntity,
  ): Promise<Record<string, ClipImageRef>> {
    const current = viewIdsOf(generation)
    const confirmed = generation.productViewsConfirmedIds ?? {}
    if (!isProductViewsConfirmed(generation.characters, current, confirmed)) {
      throw new Error('角色设定图尚未确认')
    }
    const views: Record<string, ClipImageRef> = {}
    for (const character of generation.characters) {
      const itemId = confirmed[character.name]
      if (!itemId) continue
      const item = await this.viewRepository.findOne({
        where: { generationId: generation.id, id: itemId },
      })
      if (!item?.storageKey) throw new Error(`角色设定图不存在：${character.name} ${itemId}`)
      const ref = imageRefOf(item.storageKey, item.sha256)
      if (!ref) throw new Error(`角色设定图信息不完整：${itemId}`)
      views[character.name] = ref
    }
    return views
  }

  async isRunning(generation: VideoGenerationEntity): Promise<boolean> {
    if (!generation.productViewRound) return false
    const state = await this.queue.getJobState(
      productViewJobId(generation.id, generation.productViewRound),
    )
    return LIVE_JOB_STATES.has(state)
  }

  private async findOrFail(id: string): Promise<VideoGenerationEntity> {
    const generation = await this.generationRepository.findOne({ where: { id } })
    if (!generation) throw BusinessException.notFound('生成任务', id)
    return generation
  }

  private async assertIdle(
    generation: VideoGenerationEntity,
    message = '角色设定图正在生成中，请稍后再试',
  ): Promise<void> {
    if (await this.isRunning(generation)) throw BusinessException.invalidState(message)
  }

  /** 更新选用并把版本号加 1；版本号已变化说明有并发修改 */
  private async bump(generation: VideoGenerationEntity, ids: ProductViewIds): Promise<number> {
    const round = generation.productViewRound + 1
    const result = await this.generationRepository.update(
      { id: generation.id, productViewRound: generation.productViewRound },
      { productViewIds: ids, productViewRound: round },
    )
    if (!result.affected) throw BusinessException.invalidState(CONFLICT_MESSAGE)
    return round
  }

  /**
   * 本次要（重新）生成的角色：指定角色时只重画这些角色，否则只补还没有可用设定图的角色。
   * 选用记录存在但生成未成功（如执行中断、旧数据）也算缺图，否则这些角色永远无法重新生成。
   */
  private async targetsOf(
    generation: VideoGenerationEntity,
    requested: readonly string[] | undefined,
  ): Promise<VideoCharacter[]> {
    const current = viewIdsOf(generation)
    if (requested?.length) {
      const known = new Set(generation.characters.map(character => character.name))
      const unknown = requested.filter(name => !known.has(name))
      if (unknown.length) {
        throw validationFailed(`角色不在当前脚本的角色列表中：${unknown.join('、')}`)
      }
      return generation.characters.filter(character => requested.includes(character.name))
    }
    const ready = await this.succeededIds(generation.id, current)
    return generation.characters.filter(character => {
      const id = current[character.name]
      return !id || !ready.has(id)
    })
  }

  /** 已生成成功且写入存储的设定图 id；选用记录存在但未成功时不算就绪 */
  private async succeededIds(generationId: string, ids: ProductViewIds): Promise<Set<string>> {
    const values = Object.values(ids).filter((id): id is string => Boolean(id))
    if (!values.length) return new Set()
    const rows = await this.viewRepository.find({
      where: {
        generationId,
        id: In(values),
        view: PRODUCT_SHEET_VIEW,
        status: ProductViewStatus.SUCCEEDED,
      },
    })
    return new Set(rows.filter(row => Boolean(row.storageKey)).map(row => row.id))
  }

  /** 每个角色的当前选用都已生成成功 */
  private async allReady(generationId: string, ids: ProductViewIds): Promise<boolean> {
    const ready = await this.succeededIds(generationId, ids)
    return Object.values(ids).every(id => Boolean(id) && ready.has(id as string))
  }

  private async submit(
    generation: VideoGenerationEntity,
    note: string | null,
    targets: VideoCharacter[],
  ): Promise<void> {
    const model = await this.modelSettings.productViewModel()
    const current = viewIdsOf(generation)
    if (generation.imageKey && !model.supportsReferenceImages)
      throw validationFailed(`图像模型 ${model.label} 未声明支持参考图，无法使用任务上传的用户图片`)
    if (note && !model.supportsEdit)
      throw validationFailed(`图像模型 ${model.label} 未声明支持编辑，不能附带修改意见`)
    if (targets.some(character => current[character.name]) && !model.supportsReferenceImages)
      throw validationFailed(`图像模型 ${model.label} 未声明支持参考图，无法在已有设定图上继续生成`)
    const generationId = generation.id
    const round = await this.bump(generation, current)
    await this.viewRepository.insert(
      targets.map(character => ({
        id: randomUUID(),
        generationId,
        characterName: character.name,
        view: PRODUCT_SHEET_VIEW,
        source: ProductViewSource.GENERATED,
        round,
        status: ProductViewStatus.PENDING,
        storageKey: null,
        contentType: null,
        sha256: null,
        note,
        engine: null,
        error: null,
      })),
    )
    const jobId = productViewJobId(generationId, round)
    try {
      // 云端生图耗时长，失败后由用户决定是否重新生成，不自动重试
      await this.queue.add(
        JobName.PRODUCT_VIEWS_GENERATE,
        { generationId, round, modelId: model.id },
        {
          ...DEFAULT_JOB_OPTIONS,
          attempts: 1,
          jobId,
        },
      )
    } catch (error) {
      await this.viewRepository.update(
        { generationId, round, status: ProductViewStatus.PENDING },
        { status: ProductViewStatus.FAILED, error: toErrorMessage(error, '下发任务失败：') },
      )
      throw error
    }
    this.logger.log({ msg: '已提交角色设定图生成', generationId, round, jobId })
  }
}
