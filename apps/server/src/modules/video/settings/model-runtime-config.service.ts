/**
 * @file 模型运行时配置
 * @description 从数据库中的模型设置解析各环节默认模型与每个条目自己的端点信息（API 格式、请求地址、地址模式、密钥），供业务校验与接入层调用；可按模型标识取图像模型，让执行中的任务沿用提交时的模型。带 1 秒 TTL 缓存（API 与 worker 分进程，保存后由保存流程调用 invalidate() 递增代次并清空缓存，在途读取的结果不再写回，让本进程立即生效）。不再从环境变量或内置模型回退，未配置时抛出带可读提示的 MODEL_NOT_CONFIGURED。
 */
import { HttpStatus, Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import {
  ErrorCode,
  ModelKind,
  ModelSettingCapability,
  type ModelCatalogEntry,
  type StudioModelBrief,
  type StudioVideoModelBrief,
  type VideoClipResolution,
  type VideoStudioModelSummary,
} from '@knowframe/shared'
import { BusinessException } from '@exceptions/business.exception'
import type {
  AgentModelConfig,
  ImageModelConfig,
  ModelEndpointConfig,
  ModelRuntime,
  VideoModelConfig,
} from '@integrations/model-runtime.port'
import {
  defaultModelSettings,
  ModelSettingsRepository,
  type ModelSettingsRecord,
} from './model-settings.repository'

/** 缓存有效期：worker 侧最坏晚 1 秒看到新配置，脚本与镜头任务都在分钟级，不构成问题 */
const CACHE_TTL_MS = 1_000

const CAPABILITY_HINT: Record<ModelSettingCapability, string> = {
  [ModelSettingCapability.VIDEO_SCRIPT]: '脚本生成使用的文本模型',
  [ModelSettingCapability.VIDEO_ANALYSIS]: '视频分析使用的文本模型',
  [ModelSettingCapability.PRODUCT_VIEWS]: '角色设定图使用的图像模型',
  [ModelSettingCapability.CLIP_GENERATION]: '镜头生成使用的视频模型',
  [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: '分镜参考图生成使用的图像模型',
}

@Injectable()
export class ModelRuntimeConfig implements OnModuleInit, ModelRuntime {
  private readonly logger = new Logger(ModelRuntimeConfig.name)
  private cached: { record: ModelSettingsRecord; expiresAt: number } | null = null
  private loading: Promise<ModelSettingsRecord> | null = null
  /** 缓存代次：保存配置时递增，用于丢弃保存前发起的在途读取 */
  private epoch = 0

  constructor(private readonly repository: ModelSettingsRepository) {}

  /** 启动时预热缓存，让依赖同步读取的接入层在第一轮任务前就拿到配置 */
  async onModuleInit(): Promise<void> {
    await this.record().catch((error: unknown) => {
      this.logger.warn({
        msg: '启动时读取模型设置失败，先按空配置运行',
        error: error instanceof Error ? error.message : String(error),
      })
    })
  }

  /** 保存配置后调用：递增代次并清空缓存，保存前发起的读取不再写回，下一次读取直接查库拿到新配置 */
  invalidate(): void {
    this.epoch += 1
    this.cached = null
  }

  /** 脚本环节的文本模型；未配置时抛出可读错误 */
  async scriptModel(): Promise<AgentModelConfig> {
    return this.requireAgentModel(await this.record(), ModelSettingCapability.VIDEO_SCRIPT)
  }

  /** 视频分析环节的文本模型 */
  async analysisModel(): Promise<AgentModelConfig> {
    return this.requireAgentModel(await this.record(), ModelSettingCapability.VIDEO_ANALYSIS)
  }

  /** 角色设定图的图像模型：传模型标识时按标识取（提交时定格），标识已失效时报可读错误 */
  async productViewModel(modelId?: string | null): Promise<ImageModelConfig> {
    const record = await this.record()
    if (!modelId) {
      const model = this.defaultModelOf(record, ModelSettingCapability.PRODUCT_VIEWS)
      if (!model || model.kind !== ModelKind.IMAGE)
        throw this.notConfigured(ModelSettingCapability.PRODUCT_VIEWS)
      return this.requireImageConfig(record, model, ModelSettingCapability.PRODUCT_VIEWS)
    }
    const model = this.modelById(record, modelId)
    if (!model || model.kind !== ModelKind.IMAGE) throw this.productViewModelRemoved()
    return this.requireImageConfig(record, model, ModelSettingCapability.PRODUCT_VIEWS)
  }

  /** 分镜参考图的图像模型：传模型标识时按标识取（提交时定格），标识已失效时报可读错误 */
  async shotReferenceViewModel(modelId?: string | null): Promise<ImageModelConfig> {
    const record = await this.record()
    if (!modelId) {
      const model = this.defaultModelOf(record, ModelSettingCapability.SHOT_REFERENCE_IMAGE)
      if (!model || model.kind !== ModelKind.IMAGE)
        throw this.notConfigured(ModelSettingCapability.SHOT_REFERENCE_IMAGE)
      return this.requireImageConfig(record, model, ModelSettingCapability.SHOT_REFERENCE_IMAGE)
    }
    const model = this.modelById(record, modelId)
    if (!model || model.kind !== ModelKind.IMAGE) throw this.shotReferenceViewModelRemoved()
    return this.requireImageConfig(record, model, ModelSettingCapability.SHOT_REFERENCE_IMAGE)
  }

  /** 指定或默认的视频模型；模型不存在、条目缺密钥时抛出可读错误 */
  async clipModel(modelId?: string | null): Promise<VideoModelConfig> {
    const record = await this.record()
    const model = modelId
      ? this.modelById(record, modelId)
      : this.defaultModelOf(record, ModelSettingCapability.CLIP_GENERATION)
    if (!model || model.kind !== ModelKind.VIDEO)
      throw this.notConfigured(
        ModelSettingCapability.CLIP_GENERATION,
        modelId ? `视频模型 ${modelId} 不在模型目录中` : undefined,
      )
    return this.requireVideoConfig(record, model)
  }

  /** 全部可用的视频模型（条目有密钥），用于运行摘要与能力校验 */
  async clipModels(): Promise<VideoModelConfig[]> {
    const record = await this.record()
    return record.settings.models.flatMap(model => {
      if (model.kind !== ModelKind.VIDEO) return []
      const config = this.videoConfigOf(record, model)
      return config ? [config] : []
    })
  }

  /** 默认镜头画质；没有模型时仍返回配置中的展示值 */
  async defaultClipResolution(): Promise<VideoClipResolution> {
    return (await this.record()).settings.defaults.clipResolution
  }

  /** 运行信息中的模型摘要 */
  async summary(): Promise<VideoStudioModelSummary> {
    const record = await this.record()
    const script = this.defaultModelOf(record, ModelSettingCapability.VIDEO_SCRIPT)
    const analysis = this.defaultModelOf(record, ModelSettingCapability.VIDEO_ANALYSIS)
    const productView = this.defaultModelOf(record, ModelSettingCapability.PRODUCT_VIEWS)
    const clip = this.defaultModelOf(record, ModelSettingCapability.CLIP_GENERATION)
    const shotReference = this.defaultModelOf(record, ModelSettingCapability.SHOT_REFERENCE_IMAGE)
    return {
      scriptModel: script?.kind === ModelKind.LLM ? this.briefOf(script) : null,
      analysisModel: analysis?.kind === ModelKind.LLM ? this.briefOf(analysis) : null,
      productViewModel: productView?.kind === ModelKind.IMAGE ? this.briefOf(productView) : null,
      shotReferenceModel:
        shotReference?.kind === ModelKind.IMAGE ? this.briefOf(shotReference) : null,
      clipModels: record.settings.models.flatMap(model =>
        model.kind === ModelKind.VIDEO ? [this.videoBriefOf(model)] : [],
      ),
      defaultClipModel:
        clip?.kind === ModelKind.VIDEO && this.videoConfigOf(record, clip) ? clip.id : null,
      defaultClipResolution: record.settings.defaults.clipResolution,
      configured: {
        [ModelSettingCapability.VIDEO_SCRIPT]:
          script?.kind === ModelKind.LLM && Boolean(this.agentConfigOf(record, script)),
        [ModelSettingCapability.VIDEO_ANALYSIS]:
          analysis?.kind === ModelKind.LLM && Boolean(this.agentConfigOf(record, analysis)),
        [ModelSettingCapability.PRODUCT_VIEWS]:
          productView?.kind === ModelKind.IMAGE && Boolean(this.imageConfigOf(record, productView)),
        [ModelSettingCapability.CLIP_GENERATION]:
          clip?.kind === ModelKind.VIDEO && Boolean(this.videoConfigOf(record, clip)),
        [ModelSettingCapability.SHOT_REFERENCE_IMAGE]:
          shotReference?.kind === ModelKind.IMAGE && Boolean(this.imageConfigOf(record, shotReference)),
      },
    }
  }

  currentAgentModel(capability: ModelSettingCapability): AgentModelConfig | null {
    const record = this.peek()
    if (!record) return null
    const model = this.defaultModelOf(record, capability)
    return model?.kind === ModelKind.LLM ? this.agentConfigOf(record, model) : null
  }

  currentProductViewModel(): ImageModelConfig | null {
    const record = this.peek()
    if (!record) return null
    const model = this.defaultModelOf(record, ModelSettingCapability.PRODUCT_VIEWS)
    return model?.kind === ModelKind.IMAGE ? this.imageConfigOf(record, model) : null
  }

  currentShotReferenceViewModel(): ImageModelConfig | null {
    const record = this.peek()
    if (!record) return null
    const model = this.defaultModelOf(record, ModelSettingCapability.SHOT_REFERENCE_IMAGE)
    return model?.kind === ModelKind.IMAGE ? this.imageConfigOf(record, model) : null
  }

  currentClipModel(modelId: string | null): VideoModelConfig | null {
    const record = this.peek()
    if (!record) return null
    const model = modelId
      ? this.modelById(record, modelId)
      : this.defaultModelOf(record, ModelSettingCapability.CLIP_GENERATION)
    return model?.kind === ModelKind.VIDEO ? this.videoConfigOf(record, model) : null
  }

  currentVideoModel(modelId: string): VideoModelConfig | null {
    const record = this.peek()
    if (!record) return null
    const model = this.modelById(record, modelId)
    return model?.kind === ModelKind.VIDEO ? this.videoConfigOf(record, model) : null
  }

  /** 同步读取最近一次加载结果；没有缓存或已过期时后台刷新，本次返回旧值或 null */
  private peek(): ModelSettingsRecord | null {
    if (!this.cached) {
      void this.record().catch(() => undefined)
      return null
    }
    if (this.cached.expiresAt <= Date.now() && !this.loading)
      void this.record().catch(() => undefined)
    return this.cached.record
  }

  /** 带 TTL 的读取；并发调用共用同一次查库，查库失败时按空配置继续提供服务 */
  private async record(): Promise<ModelSettingsRecord> {
    if (this.cached && this.cached.expiresAt > Date.now()) return this.cached.record
    if (this.loading) return this.loading
    // 记下发起时的代次：期间保存了配置就不把旧结果写回缓存，避免覆盖新配置
    const epoch = this.epoch
    this.loading = this.repository
      .load()
      .catch((error: unknown) => {
        this.logger.warn({
          msg: '读取模型设置失败，已按空配置继续',
          error: error instanceof Error ? error.message : String(error),
        })
        return {
          settings: defaultModelSettings(),
          modelKeys: {},
          version: 0,
          updatedAt: new Date(),
        }
      })
      .then(record => {
        if (epoch === this.epoch)
          this.cached = { record, expiresAt: Date.now() + CACHE_TTL_MS }
        return record
      })
      .finally(() => {
        this.loading = null
      })
    return this.loading
  }

  private requireAgentModel(
    record: ModelSettingsRecord,
    capability: ModelSettingCapability,
  ): AgentModelConfig {
    const model = this.defaultModelOf(record, capability)
    if (!model || model.kind !== ModelKind.LLM) throw this.notConfigured(capability)
    const config = this.agentConfigOf(record, model)
    if (!config) throw this.notConfigured(capability, this.missingKeyDetail(model))
    return config
  }

  private requireImageConfig(
    record: ModelSettingsRecord,
    model: ModelCatalogEntry,
    capability: ModelSettingCapability,
  ): ImageModelConfig {
    const config = this.imageConfigOf(record, model)
    if (!config) throw this.notConfigured(capability, this.missingKeyDetail(model))
    return config
  }

  private requireVideoConfig(
    record: ModelSettingsRecord,
    model: ModelCatalogEntry,
  ): VideoModelConfig {
    const config = this.videoConfigOf(record, model)
    if (!config)
      throw this.notConfigured(ModelSettingCapability.CLIP_GENERATION, this.missingKeyDetail(model))
    return config
  }

  private defaultModelOf(
    record: ModelSettingsRecord,
    capability: ModelSettingCapability,
  ): ModelCatalogEntry | null {
    const id = record.settings.defaults[capability]
    return id ? this.modelById(record, id) : null
  }

  private modelById(record: ModelSettingsRecord, id: string): ModelCatalogEntry | null {
    return record.settings.models.find(model => model.id === id) ?? null
  }

  /** 条目自己的端点信息；缺密钥时返回 null */
  private endpointConfigOf(
    record: ModelSettingsRecord,
    model: ModelCatalogEntry,
  ): ModelEndpointConfig | null {
    const apiKey = record.modelKeys[model.id]
    if (!apiKey) return null
    return {
      apiFormat: model.apiFormat,
      endpoint: model.endpoint,
      endpointMode: model.endpointMode,
      apiKey,
    }
  }

  private agentConfigOf(
    record: ModelSettingsRecord,
    model: ModelCatalogEntry,
  ): AgentModelConfig | null {
    const endpoint = this.endpointConfigOf(record, model)
    if (!endpoint) return null
    return { ...endpoint, id: model.id, label: model.label, model: model.model }
  }

  private imageConfigOf(
    record: ModelSettingsRecord,
    model: ModelCatalogEntry,
  ): ImageModelConfig | null {
    if (model.kind !== ModelKind.IMAGE) return null
    const endpoint = this.endpointConfigOf(record, model)
    if (!endpoint) return null
    return {
      ...endpoint,
      id: model.id,
      label: model.label,
      model: model.model,
      editModel: model.editModel?.trim() ? model.editModel : null,
      supportsReferenceImages: model.supportsReferenceImages,
      supportsEdit: model.supportsEdit,
    }
  }

  private videoConfigOf(
    record: ModelSettingsRecord,
    model: ModelCatalogEntry,
  ): VideoModelConfig | null {
    if (model.kind !== ModelKind.VIDEO) return null
    const endpoint = this.endpointConfigOf(record, model)
    if (!endpoint) return null
    return {
      ...endpoint,
      id: model.id,
      label: model.label,
      model: model.model,
      resolutions: model.resolutions,
      maxDurationSec: model.maxDurationSec,
      maxReferenceImages: model.maxReferenceImages,
      supportsFirstFrame: model.supportsFirstFrame,
      supportsAudio: model.supportsAudio,
    }
  }

  private briefOf(model: ModelCatalogEntry): StudioModelBrief {
    return {
      id: model.id,
      label: model.label,
      model: model.model,
      apiFormat: model.apiFormat,
    }
  }

  private videoBriefOf(
    model: Extract<ModelCatalogEntry, { kind: typeof ModelKind.VIDEO }>,
  ): StudioVideoModelBrief {
    return {
      ...this.briefOf(model),
      resolutions: model.resolutions,
      maxDurationSec: model.maxDurationSec,
      maxReferenceImages: model.maxReferenceImages,
      supportsFirstFrame: model.supportsFirstFrame,
      supportsAudio: model.supportsAudio,
    }
  }

  private missingKeyDetail(model: ModelCatalogEntry): string {
    return `模型「${model.label}」还没有保存 API key，请先到模型设置中填写`
  }

  private notConfigured(capability: ModelSettingCapability, detail?: string): BusinessException {
    const base = `尚未配置${CAPABILITY_HINT[capability]}，请先到模型设置中完成配置`
    return new BusinessException(
      ErrorCode.MODEL_NOT_CONFIGURED,
      detail ? `${base}：${detail}` : base,
      HttpStatus.BAD_REQUEST,
    )
  }

  /** 任务提交时选定的图像模型已不在模型目录中或类型已变化 */
  private productViewModelRemoved(): BusinessException {
    return new BusinessException(
      ErrorCode.MODEL_NOT_CONFIGURED,
      '提交时的图像模型已被删除，请重新选择模型',
      HttpStatus.BAD_REQUEST,
    )
  }

  /** 任务提交时选定的分镜参考图模型已不在模型目录中或类型已变化 */
  private shotReferenceViewModelRemoved(): BusinessException {
    return new BusinessException(
      ErrorCode.MODEL_NOT_CONFIGURED,
      '提交时的分镜参考图模型已被删除，请重新选择模型',
      HttpStatus.BAD_REQUEST,
    )
  }
}
