/**
 * @file 模型设置服务
 * @description 提供模型设置的读取（密钥只回传掩码与末四位）、保存（版本不一致返回 409、apiKey 留空沿用原值、clearApiKey 显式清空，保存后让本进程的运行时配置立即失效）与连通性测试（用请求体中的值探测；自定义模型未填密钥时沿用已保存的密钥，否则已配置好的模型无法验证）。不写库、不改生效配置；回退链在 ModelRuntimeConfig 中解析，本服务不读环境变量。
 */
import { Injectable, Logger } from '@nestjs/common'
import {
  CUSTOM_MODEL_API_KEY_TAIL,
  ModelConnectionTarget,
  type ModelConnectionTestRequest,
  type ModelConnectionTestResult,
  type ModelSettingsView,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { probeModelConnection } from '@integrations/model-connection.probe'
import { ModelRuntimeConfig } from './model-runtime-config.service'
import { ModelSettingsRepository, type ModelSettingsRecord } from './model-settings.repository'

@Injectable()
export class ModelSettingsService {
  private readonly logger = new Logger(ModelSettingsService.name)

  constructor(
    private readonly repository: ModelSettingsRepository,
    private readonly runtime: ModelRuntimeConfig,
  ) {}

  async get(): Promise<ModelSettingsView> {
    return this.toView(await this.repository.load())
  }

  async save(input: UpdateModelSettingsRequest): Promise<ModelSettingsView> {
    const current = await this.repository.load()
    const saved = await this.repository.save(input, resolveApiKey(input, current.apiKey))
    // 本进程立即生效；其他进程最坏等缓存过期（1 秒）
    this.runtime.invalidate()
    this.logger.log({
      msg: '已保存模型设置',
      version: saved.version,
      customModelCapabilities: Object.values(saved.settings.customModels).filter(Boolean).length,
    })
    return this.toView(saved)
  }

  /**
   * 只探测请求体中的值：不读也不改已保存的配置
   * 例外是密钥留空——表单留空表示沿用已保存的密钥，否则已配置好的模型永远测不通
   */
  async testConnection(input: ModelConnectionTestRequest): Promise<ModelConnectionTestResult> {
    if (input.apiKey || input.target !== ModelConnectionTarget.CUSTOM_MODEL)
      return probeModelConnection(input)
    const current = await this.repository.load()
    return probeModelConnection({ ...input, apiKey: current.apiKey ?? undefined })
  }

  private async toView(record: ModelSettingsRecord): Promise<ModelSettingsView> {
    const { settings, apiKey } = record
    return {
      defaultEngine: settings.defaultEngine,
      engines: settings.engines,
      customModels: settings.customModels,
      hasApiKey: Boolean(apiKey),
      apiKeyMasked: maskApiKey(apiKey),
      clipModels: settings.clipModels,
      version: record.version,
      updatedAt: record.updatedAt.toISOString(),
      sources: await this.runtime.sources(),
    }
  }
}

/** 只保留末四位：读取接口与日志都不出现明文 */
function maskApiKey(apiKey: string | null): string | null {
  return apiKey ? `****${apiKey.slice(-CUSTOM_MODEL_API_KEY_TAIL)}` : null
}

/** 留空沿用原值；clearApiKey 显式清空（同时提交新密钥会被共享 schema 拒绝） */
function resolveApiKey(input: UpdateModelSettingsRequest, current: string | null): string | null {
  if (input.clearApiKey) return null
  const next = input.apiKey?.trim()
  return next ? next : current
}
