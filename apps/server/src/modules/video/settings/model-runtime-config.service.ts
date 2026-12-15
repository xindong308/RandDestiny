/**
 * @file 模型运行时配置
 * @description 按「数据库中的设置 → 环境变量 → 内置默认值」逐项解析各环节引擎、自定义大模型与镜头模型目录，并返回「值 + 来源」；带 1 秒 TTL 缓存（API 与 worker 分进程，保存后由保存流程调用 invalidate() 让本进程立即生效）。同步的 current* 方法读取最近一次加载结果，供无法等待 IO 的 engineOf 使用。业务与适配器都只读它，不直接读 ConfigService 的模型相关字段。
 */
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  AGENT_ENGINE_OPTIONS,
  AgentEngineId,
  CustomModelCapability,
  DEFAULT_AGENT_ENGINE,
  MODEL_SETTING_CAPABILITIES,
  ModelSettingCapability,
  ModelSettingSource,
  VideoClipModel,
  VideoClipResolution,
  type ModelSettingSourceMap,
  type VideoClipModelEntryInput,
  type VideoStudioModelSummary,
} from '@knowframe/shared'
import type { Env } from '@configs/env.config'
import {
  AgentCapability,
  type AgentCustomModelConfig,
  type AgentModelRuntime,
} from '@integrations/agent/agent.port'
import {
  defaultModelSettings,
  ModelSettingsRepository,
  type ModelSettingsRecord,
} from './model-settings.repository'

/** 缓存有效期：worker 侧最坏晚 1 秒看到新配置，脚本与镜头任务都在分钟级，不构成问题 */
const CACHE_TTL_MS = 1_000

/** 各环节引擎的环境变量回退，未配置时继续回退到全局默认引擎 */
const ENGINE_ENV = {
  [ModelSettingCapability.VIDEO_SCRIPT]: 'MASTRA_VIDEO_SCRIPT_ENGINE',
  [ModelSettingCapability.VIDEO_ANALYSIS]: 'MASTRA_VIDEO_ANALYSIS_ENGINE',
  [ModelSettingCapability.PRODUCT_VIEWS]: 'MASTRA_PRODUCT_VIEW_ENGINE',
} as const satisfies Record<ModelSettingCapability, keyof Env>

const CAPABILITIES: readonly ModelSettingCapability[] = MODEL_SETTING_CAPABILITIES.map(
  item => item.id,
)

/** 一项配置的实际生效值与来源 */
export interface ResolvedModelSetting<T> {
  value: T
  source: ModelSettingSource
}

@Injectable()
export class ModelRuntimeConfig implements OnModuleInit, AgentModelRuntime {
  private readonly logger = new Logger(ModelRuntimeConfig.name)
  private cached: { record: ModelSettingsRecord; expiresAt: number } | null = null
  private loading: Promise<ModelSettingsRecord> | null = null

  constructor(
    private readonly repository: ModelSettingsRepository,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** 启动时预热缓存，让依赖同步读取的引擎展示在第一轮任务前就准确 */
  async onModuleInit(): Promise<void> {
    await this.record().catch((error: unknown) => {
      this.logger.warn({
        msg: '启动时读取模型设置失败，先按环境变量与默认值运行',
        error: error instanceof Error ? error.message : String(error),
      })
    })
  }

  /** 保存配置后调用：下一次读取重新查库，本进程立即生效 */
  invalidate(): void {
    this.cached = null
  }

  async defaultEngine(): Promise<ResolvedModelSetting<AgentEngineId>> {
    return this.resolveDefaultEngine(await this.record())
  }

  async engineOf(capability: ModelSettingCapability): Promise<ResolvedModelSetting<AgentEngineId>> {
    return this.resolveEngine(capability, await this.record())
  }

  /** 各环节实际生效的引擎（已把「跟随全局默认」解析为具体引擎） */
  async effectiveEngines(): Promise<Record<ModelSettingCapability, AgentEngineId>> {
    const record = await this.record()
    return resolveEngines(capability => this.resolveEngine(capability, record).value)
  }

  /** 某个环节的自定义大模型配置，含明文密钥，仅供后端内部使用 */
  async customModel(capability: CustomModelCapability): Promise<AgentCustomModelConfig> {
    return this.resolveCustomModel(capability, await this.record()).value
  }

  async clipModels(): Promise<ResolvedModelSetting<VideoClipModelEntryInput[]>> {
    return this.resolveClipModels(await this.record())
  }

  async defaultClipModel(): Promise<ResolvedModelSetting<string>> {
    return this.resolveDefaultClipModel(await this.record())
  }

  async defaultClipResolution(): Promise<ResolvedModelSetting<VideoClipResolution>> {
    return this.resolveDefaultClipResolution()
  }

  /** 每一项配置的实际来源，用于在界面上说明改动是否真的生效 */
  async sources(): Promise<ModelSettingSourceMap> {
    return this.sourcesOf(await this.record())
  }

  /** 运行信息中的模型摘要 */
  async summary(): Promise<VideoStudioModelSummary> {
    const record = await this.record()
    const scriptCustom = this.resolveCustomModel(CustomModelCapability.VIDEO_SCRIPT, record).value
    const analysisCustom = this.resolveCustomModel(
      CustomModelCapability.VIDEO_ANALYSIS,
      record,
    ).value
    return {
      defaultEngine: this.resolveDefaultEngine(record).value,
      effectiveEngines: resolveEngines(capability => this.resolveEngine(capability, record).value),
      sources: this.sourcesOf(record),
      engineOptions: AGENT_ENGINE_OPTIONS.map(option => ({ id: option.id, label: option.label })),
      customModel: {
        enabled: scriptCustom.enabled || analysisCustom.enabled,
        model: scriptCustom.model ?? analysisCustom.model,
        hasApiKey: Boolean(record.apiKey),
      },
      clipModels: this.resolveClipModels(record).value,
      defaultClipModel: this.resolveDefaultClipModel(record).value,
      defaultClipResolution: this.resolveDefaultClipResolution().value,
    }
  }

  /** 全局默认引擎（同步，读最近一次加载结果） */
  currentDefaultEngine(): AgentEngineId {
    return this.resolveDefaultEngine(this.peek()).value
  }

  /** 某项能力实际使用的引擎（同步，读最近一次加载结果） */
  currentEngineOf(capability: ModelSettingCapability): AgentEngineId {
    return this.resolveEngine(capability, this.peek()).value
  }

  /** 某个环节的自定义大模型配置（同步，读最近一次加载结果） */
  currentCustomModel(capability: AgentCapability): AgentCustomModelConfig {
    if (capability === AgentCapability.PRODUCT_VIEWS) {
      return { enabled: false, baseUrl: null, model: null, apiKey: null }
    }
    return this.resolveCustomModel(capability, this.peek()).value
  }

  private peek(): ModelSettingsRecord | null {
    return this.cached?.record ?? null
  }

  /** 带 TTL 的读取；并发调用共用同一次查库，查库失败时也按默认值继续提供服务 */
  private async record(): Promise<ModelSettingsRecord> {
    if (this.cached && this.cached.expiresAt > Date.now()) return this.cached.record
    if (this.loading) return this.loading
    this.loading = this.repository
      .load()
      .catch((error: unknown) => {
        this.logger.warn({
          msg: '读取模型设置失败，已按默认值继续',
          error: error instanceof Error ? error.message : String(error),
        })
        return {
          settings: defaultModelSettings(),
          apiKey: null,
          version: 0,
          updatedAt: new Date(),
        }
      })
      .then(record => {
        this.cached = { record, expiresAt: Date.now() + CACHE_TTL_MS }
        return record
      })
      .finally(() => {
        this.loading = null
      })
    return this.loading
  }

  /** version 大于 0 表示用户保存过设置；否则仍是播种的初始行，继续按环境变量与默认值解析 */
  private savedByUser(record: ModelSettingsRecord | null): record is ModelSettingsRecord {
    return Boolean(record && record.version > 0)
  }

  private resolveDefaultEngine(
    record: ModelSettingsRecord | null,
  ): ResolvedModelSetting<AgentEngineId> {
    if (this.savedByUser(record)) {
      return { value: record.settings.defaultEngine, source: ModelSettingSource.DATABASE }
    }
    const fromEnv = this.config.get('MASTRA_ENGINE', { infer: true })
    if (fromEnv) return { value: fromEnv, source: ModelSettingSource.ENV }
    return { value: DEFAULT_AGENT_ENGINE, source: ModelSettingSource.DEFAULT }
  }

  private resolveEngine(
    capability: ModelSettingCapability,
    record: ModelSettingsRecord | null,
  ): ResolvedModelSetting<AgentEngineId> {
    if (this.savedByUser(record)) {
      const explicit = record.settings.engines[capability]
      // 选了「跟随全局默认」时值来自全局默认，但这一项本身仍由数据库决定
      return explicit
        ? { value: explicit, source: ModelSettingSource.DATABASE }
        : { value: this.resolveDefaultEngine(record).value, source: ModelSettingSource.DATABASE }
    }
    const fromEnv = this.config.get(ENGINE_ENV[capability], { infer: true })
    if (fromEnv) return { value: fromEnv, source: ModelSettingSource.ENV }
    return this.resolveDefaultEngine(record)
  }

  private resolveCustomModel(
    capability: CustomModelCapability,
    record: ModelSettingsRecord | null,
  ): ResolvedModelSetting<AgentCustomModelConfig> {
    if (this.savedByUser(record)) {
      const entry = record.settings.customModels[capability]
      if (entry) {
        return {
          value: {
            enabled: true,
            baseUrl: entry.baseUrl,
            model: entry.model,
            apiKey: record.apiKey,
          },
          source: ModelSettingSource.DATABASE,
        }
      }
    }
    return {
      value: { enabled: false, baseUrl: null, model: null, apiKey: null },
      source: ModelSettingSource.DEFAULT,
    }
  }

  private resolveClipModels(
    record: ModelSettingsRecord | null,
  ): ResolvedModelSetting<VideoClipModelEntryInput[]> {
    if (this.savedByUser(record)) {
      return { value: record.settings.clipModels, source: ModelSettingSource.DATABASE }
    }
    return { value: defaultModelSettings().clipModels, source: ModelSettingSource.DEFAULT }
  }

  /** 目录默认模型：优先内置默认模型（happywan），其次目录第一条；来源跟随目录本身 */
  private resolveDefaultClipModel(
    record: ModelSettingsRecord | null,
  ): ResolvedModelSetting<string> {
    const catalog = this.resolveClipModels(record)
    const preferred =
      catalog.value.find(model => model.id === VideoClipModel.HAPPYWAN) ?? catalog.value[0]
    return { value: preferred?.id ?? VideoClipModel.HAPPYWAN, source: catalog.source }
  }

  private resolveDefaultClipResolution(): ResolvedModelSetting<VideoClipResolution> {
    const fromEnv = this.config.get('COMFYUI_VIDEO_RESOLUTION', { infer: true })
    if (fromEnv) return { value: fromEnv, source: ModelSettingSource.ENV }
    return { value: VideoClipResolution.P720, source: ModelSettingSource.DEFAULT }
  }

  private sourcesOf(record: ModelSettingsRecord): ModelSettingSourceMap {
    return {
      defaultEngine: this.resolveDefaultEngine(record).source,
      [ModelSettingCapability.VIDEO_SCRIPT]: this.resolveEngine(
        ModelSettingCapability.VIDEO_SCRIPT,
        record,
      ).source,
      [ModelSettingCapability.VIDEO_ANALYSIS]: this.resolveEngine(
        ModelSettingCapability.VIDEO_ANALYSIS,
        record,
      ).source,
      [ModelSettingCapability.PRODUCT_VIEWS]: this.resolveEngine(
        ModelSettingCapability.PRODUCT_VIEWS,
        record,
      ).source,
      clipModels: this.resolveClipModels(record).source,
    }
  }
}

/** 按固定的环节顺序组装生效引擎，保证返回结构稳定 */
function resolveEngines(
  engineOf: (capability: ModelSettingCapability) => AgentEngineId,
): Record<ModelSettingCapability, AgentEngineId> {
  return Object.fromEntries(
    CAPABILITIES.map(capability => [capability, engineOf(capability)]),
  ) as Record<ModelSettingCapability, AgentEngineId>
}
