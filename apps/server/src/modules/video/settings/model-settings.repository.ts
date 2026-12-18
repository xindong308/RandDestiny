/**
 * @file 模型设置仓储
 * @description 读取固定主键的模型设置行并对内保存：把每个模型条目自己的密钥拆到服务端字段，空表时播种空配置（并发首次读取由唯一键冲突兜住），payload 损坏或仍是旧结构时回退空配置并告警；保存时用 version 做乐观锁、不匹配即冲突。不解析环境变量，也不决定对外展示形式。
 */
import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { z } from 'zod'
import {
  DEFAULT_MODEL_SETTINGS,
  ErrorCode,
  MODEL_SETTINGS_ID,
  ModelApiFormat,
  ModelKind,
  ModelSettingsSchema,
  type ModelCatalogEntry,
  type ModelSettings,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { BusinessException } from '@exceptions/business.exception'
import { isUniqueViolation } from '@utils/db-error.util'
import {
  type AppSettingsModel,
  type AppSettingsPayload,
  AppSettingsEntity,
} from '../entities/app-settings.entity'

/** 读取到的一行设置：对外结构、逐模型密钥与版本信息 */
export interface ModelSettingsRecord {
  settings: ModelSettings
  /** 模型标识 → 明文密钥；未配置为 null */
  modelKeys: Record<string, string | null>
  /** 0 表示仍是首次播种的初始配置，用户保存后不再为 0 */
  version: number
  updatedAt: Date
}

/** 空配置：每次返回新对象，避免调用方改动共享常量 */
export function defaultModelSettings(): ModelSettings {
  return ModelSettingsSchema.parse(DEFAULT_MODEL_SETTINGS)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

@Injectable()
export class ModelSettingsRepository {
  private readonly logger = new Logger(ModelSettingsRepository.name)

  constructor(
    @InjectRepository(AppSettingsEntity)
    private readonly rows: Repository<AppSettingsEntity>,
  ) {}

  /** 读取设置；表为空时先播种，payload 不合法时回退空配置 */
  async load(): Promise<ModelSettingsRecord> {
    const row =
      (await this.rows.findOne({ where: { id: MODEL_SETTINGS_ID } })) ?? (await this.seed())
    return row ? this.toRecord(row) : this.fallbackRecord()
  }

  /** 带版本条件的保存：版本不一致（其他页面已保存）返回 409，不覆盖对方结果 */
  async save(
    input: UpdateModelSettingsRequest,
    modelKeys: Record<string, string | null>,
  ): Promise<ModelSettingsRecord> {
    const payload: AppSettingsPayload = {
      models: input.models.map(model => toStoredModel(model, modelKeys[model.id] ?? null)),
      defaults: input.defaults,
    }
    const result = await this.rows.update(
      { id: MODEL_SETTINGS_ID, version: input.version },
      { payload, version: input.version + 1 },
    )
    if (!result.affected) {
      throw new BusinessException(
        ErrorCode.INVALID_STATE,
        '模型设置已被其他页面修改，请刷新后重试',
        HttpStatus.CONFLICT,
      )
    }
    const row = await this.rows.findOne({ where: { id: MODEL_SETTINGS_ID } })
    if (!row) throw BusinessException.notFound('模型设置', MODEL_SETTINGS_ID)
    return this.toRecord(row)
  }

  /** 首次读取时写入初始行；并发写入时以先写入的行为准，重复插入视为成功 */
  private async seed(): Promise<AppSettingsEntity | null> {
    const settings = defaultModelSettings()
    const payload: AppSettingsPayload = {
      models: [],
      defaults: settings.defaults,
    }
    try {
      await this.rows.insert({ id: MODEL_SETTINGS_ID, payload, version: 0 })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
    }
    return this.rows.findOne({ where: { id: MODEL_SETTINGS_ID } })
  }

  /** payload 可能是旧结构或被手工改坏：整行回退空配置，保留版本与保存时间 */
  private toRecord(row: AppSettingsEntity): ModelSettingsRecord {
    const normalized = normalizePayload(row.payload)
    const parsed = normalized ? ModelSettingsSchema.safeParse(normalized) : null
    if (!parsed?.success) {
      this.logger.warn({
        msg: '模型设置内容损坏或仍是旧结构，已回退到空配置',
        id: row.id,
        error: parsed ? z.prettifyError(parsed.error) : 'payload 不是对象',
      })
      return {
        settings: defaultModelSettings(),
        modelKeys: {},
        version: row.version,
        updatedAt: row.updatedAt,
      }
    }
    return {
      settings: parsed.data,
      modelKeys: readModelKeys(row.payload),
      version: row.version,
      updatedAt: row.updatedAt,
    }
  }

  /** 表不可写（例如数据库异常）时的兜底：仍以空配置对外提供服务 */
  private fallbackRecord(): ModelSettingsRecord {
    this.logger.warn({ msg: '模型设置行不可用，已回退到空配置', id: MODEL_SETTINGS_ID })
    return {
      settings: defaultModelSettings(),
      modelKeys: {},
      version: 0,
      updatedAt: new Date(),
    }
  }
}

/** 保存时只保留可持久化字段，密钥单独从合并结果写入 */
function toStoredModel(
  model: UpdateModelSettingsRequest['models'][number],
  apiKey: string | null,
): AppSettingsModel {
  const { apiKey: _submittedKey, clearApiKey: _clearFlag, ...catalog } = model
  return { ...(catalog as ModelCatalogEntry), apiKey }
}

/** 去掉服务端密钥后再交给共享 schema 校验；旧快照缺失的默认环节用默认配置补齐，避免因新增环节导致整行回退空配置 */
function normalizePayload(payload: unknown): unknown {
  if (!isRecord(payload)) return null
  const rawModels = Array.isArray(payload.models) ? payload.models : []
  const models = rawModels.flatMap(model => {
    if (!isRecord(model)) return []
    const { apiKey: _apiKey, ...rest } = model
    return [normalizeModelEntry(rest)]
  })
  const defaults = isRecord(payload.defaults)
    ? { ...defaultModelSettings().defaults, ...payload.defaults }
    : defaultModelSettings().defaults
  return { models, defaults }
}

/** 旧版「多模态」条目用文本格式（openai-chat-completions）且缺少图像能力字段，读取时迁移为图像生成格式，避免整份设置回退空配置 */
function normalizeModelEntry(model: Record<string, unknown>): Record<string, unknown> {
  if (model.kind !== ModelKind.MULTIMODAL) return model
  const legacy =
    model.apiFormat !== ModelApiFormat.DASHSCOPE_IMAGE || !('supportsReferenceImages' in model)
  if (!legacy) return model
  return {
    ...model,
    apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
    supportsReferenceImages: model.supportsReferenceImages ?? true,
    supportsEdit: model.supportsEdit ?? true,
    editModel: model.editModel ?? null,
  }
}

/** 读取每个条目保存的明文密钥；只保留字符串且有内容的值 */
function readModelKeys(payload: unknown): Record<string, string | null> {
  if (!isRecord(payload) || !Array.isArray(payload.models)) return {}
  const keys: Record<string, string | null> = {}
  for (const model of payload.models) {
    if (!isRecord(model) || typeof model.id !== 'string') continue
    keys[model.id] =
      typeof model.apiKey === 'string' && model.apiKey.trim() ? model.apiKey : null
  }
  return keys
}
