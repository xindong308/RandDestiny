/**
 * @file 模型设置仓储
 * @description 读取固定主键的模型设置行并对内保存：空表时按内置默认值幂等播种（并发首次读取由唯一键冲突兜住），payload 损坏时回退默认值并告警而不抛错，保存时用 version 做乐观锁、不匹配即冲突。不解析环境变量，也不决定对外展示形式。
 */
import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { z } from 'zod'
import {
  DEFAULT_MODEL_SETTINGS,
  ErrorCode,
  MODEL_SETTINGS_ID,
  ModelSettingCapability,
  ModelSettingsSchema,
  type ModelSettings,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { BusinessException } from '@exceptions/business.exception'
import { isUniqueViolation } from '@utils/db-error.util'
import { type AppSettingsPayload, AppSettingsEntity } from '../entities/app-settings.entity'

/** 读取到的一行设置：对外结构、密钥（仅后端使用）与版本信息 */
export interface ModelSettingsRecord {
  settings: ModelSettings
  apiKey: string | null
  /** 0 表示仍是首次播种的初始配置，用户保存后不再为 0 */
  version: number
  updatedAt: Date
}

/** 内置默认值：每次返回新对象，避免调用方改动共享常量 */
export function defaultModelSettings(): ModelSettings {
  return ModelSettingsSchema.parse(DEFAULT_MODEL_SETTINGS)
}

@Injectable()
export class ModelSettingsRepository {
  private readonly logger = new Logger(ModelSettingsRepository.name)

  constructor(
    @InjectRepository(AppSettingsEntity)
    private readonly rows: Repository<AppSettingsEntity>,
  ) {}

  /** 读取设置；表为空时先播种，payload 不合法时回退默认值 */
  async load(): Promise<ModelSettingsRecord> {
    const row =
      (await this.rows.findOne({ where: { id: MODEL_SETTINGS_ID } })) ?? (await this.seed())
    return row ? this.toRecord(row) : this.fallbackRecord()
  }

  /** 带版本条件的保存：版本不一致（其他页面已保存）返回 409，不覆盖对方结果 */
  async save(
    input: UpdateModelSettingsRequest,
    apiKey: string | null,
  ): Promise<ModelSettingsRecord> {
    const payload: AppSettingsPayload = {
      defaultEngine: input.defaultEngine,
      engines: input.engines,
      customModels: input.customModels,
      clipModels: input.clipModels,
      apiKey,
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
    const payload: AppSettingsPayload = { ...defaultModelSettings(), apiKey: null }
    try {
      await this.rows.insert({
        id: MODEL_SETTINGS_ID,
        payload,
        version: 0,
      })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
    }
    return this.rows.findOne({ where: { id: MODEL_SETTINGS_ID } })
  }

  /** payload 可能是旧结构或被手工改坏：整行回退默认值，保留版本与保存时间 */
  private toRecord(row: AppSettingsEntity): ModelSettingsRecord {
    const parsed = ModelSettingsSchema.safeParse(migrateCustomModels(row.payload))
    if (!parsed.success) {
      this.logger.warn({
        msg: '模型设置内容损坏，已回退到默认值',
        id: row.id,
        error: z.prettifyError(parsed.error),
      })
      return {
        settings: defaultModelSettings(),
        apiKey: null,
        version: row.version,
        updatedAt: row.updatedAt,
      }
    }
    const apiKey = readApiKey(row.payload)
    return { settings: parsed.data, apiKey, version: row.version, updatedAt: row.updatedAt }
  }

  /** 表不可写（例如数据库异常）时的兜底：仍以默认值对外提供服务 */
  private fallbackRecord(): ModelSettingsRecord {
    this.logger.warn({ msg: '模型设置行不可用，已回退到默认值', id: MODEL_SETTINGS_ID })
    return {
      settings: defaultModelSettings(),
      apiKey: null,
      version: 0,
      updatedAt: new Date(),
    }
  }
}

function readApiKey(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null
  const value = (payload as { apiKey?: unknown }).apiKey
  return typeof value === 'string' && value.trim() ? value : null
}

/** 旧版把自定义模型存成单个 customModel；迁移为脚本/分析各一份，密钥仍沿用行内的 apiKey */
function migrateCustomModels(payload: unknown): unknown {
  if (typeof payload !== 'object' || payload === null) return payload
  const source = payload as Record<string, unknown>
  if ('customModels' in source || !('customModel' in source)) return payload
  const customModel = source.customModel as
    { enabled?: unknown; baseUrl?: unknown; model?: unknown } | undefined
  const baseUrl = typeof customModel?.baseUrl === 'string' ? customModel.baseUrl : null
  const model = typeof customModel?.model === 'string' ? customModel.model : null
  const entry = customModel?.enabled && baseUrl && model ? { baseUrl, model } : null
  const { customModel: _removed, ...rest } = source
  return {
    ...rest,
    customModels: {
      [ModelSettingCapability.VIDEO_SCRIPT]: entry,
      [ModelSettingCapability.VIDEO_ANALYSIS]: entry,
    },
  }
}
