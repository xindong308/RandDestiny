/**
 * @file 模型设置服务
 * @description 提供模型设置的读取（每个模型条目的密钥只回传掩码与末四位）、保存（版本不一致返回 409、逐模型保留或清空密钥、条目缺密钥返回 400）、按条目的连通性测试与可用模型列表拉取（密钥留空且带模型标识时沿用该条目的密钥）。不写库细节、不解析环境变量。
 */
import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import {
  ErrorCode,
  MODEL_API_KEY_TAIL,
  type ModelConnectionTestRequest,
  type ModelConnectionTestResult,
  type ModelListRequest,
  type ModelListResult,
  type ModelSettingsView,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { probeModelConnection } from '@integrations/model-connection.probe'
import { listAvailableModels } from '@integrations/model-list.probe'
import { BusinessException } from '@exceptions/business.exception'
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
    const modelKeys = mergeModelKeys(input, current.modelKeys)
    assertModelKeys(input, modelKeys)
    const saved = await this.repository.save(input, modelKeys)
    // 本进程立即生效；其他进程最坏等缓存过期（1 秒）
    this.runtime.invalidate()
    this.logger.log({
      msg: '已保存模型设置',
      version: saved.version,
      models: saved.settings.models.length,
    })
    return this.toView(saved)
  }

  /**
   * 只探测请求体中的条目：不读也不改已保存的配置
   * 例外是密钥留空且提供了模型标识——表单留空表示沿用该条目的已保存密钥
   */
  async testConnection(input: ModelConnectionTestRequest): Promise<ModelConnectionTestResult> {
    return probeModelConnection(await this.withSavedKey(input))
  }

  /** 拉取可用模型列表；失败返回空列表与原因，不影响手动填写 */
  async availableModels(input: ModelListRequest): Promise<ModelListResult> {
    return listAvailableModels(await this.withSavedKey(input))
  }

  private async withSavedKey<T extends ModelConnectionTestRequest | ModelListRequest>(
    input: T,
  ): Promise<T> {
    if (input.apiKey || !input.modelId) return input
    const current = await this.repository.load()
    const saved = current.settings.models.find(model => model.id === input.modelId)
    // 只有请求的端点与已保存条目完全一致时才复用密钥，避免把密钥发往请求体里的任意地址
    if (
      !saved ||
      saved.apiFormat !== input.apiFormat ||
      saved.endpointMode !== input.endpointMode ||
      saved.endpoint !== input.endpoint
    )
      return input
    const apiKey = current.modelKeys[input.modelId]
    return apiKey ? { ...input, apiKey } : input
  }

  private async toView(record: ModelSettingsRecord): Promise<ModelSettingsView> {
    return {
      models: record.settings.models.map(model => ({
        ...model,
        hasApiKey: Boolean(record.modelKeys[model.id]),
        apiKeyMasked: maskApiKey(record.modelKeys[model.id] ?? null),
      })),
      defaults: record.settings.defaults,
      version: record.version,
      updatedAt: record.updatedAt.toISOString(),
    } as ModelSettingsView
  }
}

/** 逐模型合并密钥：clearApiKey 显式清空、apiKey 覆盖、留空沿用；被删除的条目不再保留密钥 */
function mergeModelKeys(
  input: UpdateModelSettingsRequest,
  current: Record<string, string | null>,
): Record<string, string | null> {
  return Object.fromEntries(
    input.models.map(model => {
      if (model.clearApiKey) return [model.id, null]
      const next = model.apiKey?.trim()
      return [model.id, next ? next : (current[model.id] ?? null)]
    }),
  )
}

/** 每个模型条目都必须有自己的密钥，否则保存后仍不可用 */
function assertModelKeys(
  input: UpdateModelSettingsRequest,
  modelKeys: Record<string, string | null>,
): void {
  for (const model of input.models) {
    if (modelKeys[model.id]) continue
    throw new BusinessException(
      ErrorCode.VALIDATION_FAILED,
      `模型「${model.label}」还没有填写 API key，保存后无法调用`,
      HttpStatus.BAD_REQUEST,
    )
  }
}

/** 只保留末四位：读取接口与日志都不出现明文 */
function maskApiKey(apiKey: string | null): string | null {
  return apiKey ? `****${apiKey.slice(-MODEL_API_KEY_TAIL)}` : null
}
