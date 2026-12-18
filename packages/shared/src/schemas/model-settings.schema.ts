/**
 * @file 模型设置 schema
 * @description 定义逐模型条目（类型、API 格式、请求地址、地址模式、远端模型名与能力字段）、各环节默认模型、保存请求、对外视图、连通性测试与可用模型列表的校验规则；模型标识唯一、API 格式与模型类型匹配、默认模型类型与默认画质都在这里校验，密钥不出现在读取结构中。
 */
import { z } from 'zod'
import {
  ModelApiFormat,
  ModelEndpointMode,
  ModelKind,
  ModelSettingCapability,
} from '../enums/model-settings.enum'
import { VideoClipResolution } from '../enums/video-clip.enum'
import {
  MODEL_API_KEY_MAX,
  MODEL_API_FORMATS,
  MODEL_ENDPOINT_MAX,
  MODEL_ID_MAX,
  MODEL_LABEL_MAX,
  MODEL_KIND_LABELS,
  MODEL_NAME_MAX,
  isApiFormatAllowedForKind,
} from '../constants/model-settings.constants'
import {
  VIDEO_CLIP_MODEL_ID_PATTERN,
  VIDEO_CLIP_MODEL_RESOLUTIONS_MAX,
  VIDEO_MODEL_DURATION_MAX,
  VIDEO_MODEL_DURATION_MIN,
  VIDEO_MODEL_REFERENCE_IMAGES_MAX,
} from '../constants/video-clip.constants'

/** HTTP(S) 地址的形状；共享包不依赖 DOM，这里用正则而不是 URL 构造器 */
const HTTP_URL_PATTERN = /^https?:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/

/** 是否为不含凭据的 HTTP(S) 地址 */
export function isHttpUrl(value: string): boolean {
  if (!HTTP_URL_PATTERN.test(value)) return false
  // 域名部分不允许出现 user:pass@，避免把凭据写进地址
  const authority = value.slice(value.indexOf('//') + 2).split(/[/?#]/)[0] ?? ''
  return !authority.includes('@')
}

const endpointSchema = z
  .string()
  .trim()
  .max(MODEL_ENDPOINT_MAX)
  .refine(isHttpUrl, '需要 http:// 或 https:// 开头且不含用户名密码的地址')

/** 模型标识：小写字母或数字开头，只含小写字母、数字与连字符 */
export const VideoClipModelIdSchema = z
  .string()
  .trim()
  .max(MODEL_ID_MAX)
  .regex(VIDEO_CLIP_MODEL_ID_PATTERN, '模型标识只能包含小写字母、数字与连字符')

/** 模型条目公共字段：自带 API 格式与请求地址，不再引用厂商连接 */
const modelBaseShape = {
  id: VideoClipModelIdSchema,
  label: z.string().trim().min(1).max(MODEL_LABEL_MAX),
  /** 厂商侧的模型 ID，例如 gpt-4o-mini、wan2.7-r2v */
  model: z.string().trim().min(1).max(MODEL_NAME_MAX),
  apiFormat: z.enum(ModelApiFormat),
  /** 完整请求地址（full 模式）或基址（base 模式） */
  endpoint: endpointSchema,
  endpointMode: z.enum(ModelEndpointMode),
}

/** 文本大模型：脚本生成与视频分析 */
export const LlmModelEntrySchema = z.object({
  ...modelBaseShape,
  kind: z.literal(ModelKind.LLM),
})
export type LlmModelEntry = z.infer<typeof LlmModelEntrySchema>

/** 多模态模型：参考图/首帧出图；使用图像生成格式 */
export const MultimodalModelEntrySchema = z.object({
  ...modelBaseShape,
  kind: z.literal(ModelKind.MULTIMODAL),
  apiFormat: z.literal(ModelApiFormat.DASHSCOPE_IMAGE),
  supportsReferenceImages: z.boolean(),
  supportsEdit: z.boolean(),
  editModel: z.string().trim().max(MODEL_NAME_MAX).nullable(),
})
export type MultimodalModelEntry = z.infer<typeof MultimodalModelEntrySchema>

/** 图像模型：角色设定图；editModel 为空时编辑沿用 model */
export const ImageModelEntrySchema = z.object({
  ...modelBaseShape,
  kind: z.literal(ModelKind.IMAGE),
  supportsReferenceImages: z.boolean(),
  supportsEdit: z.boolean(),
  editModel: z.string().trim().max(MODEL_NAME_MAX).nullable(),
})
export type ImageModelEntry = z.infer<typeof ImageModelEntrySchema>

/** 视频模型：镜头生成；能力字段决定提交前的校验 */
export const VideoModelEntrySchema = z.object({
  ...modelBaseShape,
  kind: z.literal(ModelKind.VIDEO),
  resolutions: z.array(z.enum(VideoClipResolution)).min(1).max(VIDEO_CLIP_MODEL_RESOLUTIONS_MAX),
  maxDurationSec: z.number().int().min(VIDEO_MODEL_DURATION_MIN).max(VIDEO_MODEL_DURATION_MAX),
  maxReferenceImages: z.number().int().min(0).max(VIDEO_MODEL_REFERENCE_IMAGES_MAX),
  supportsFirstFrame: z.boolean(),
  supportsAudio: z.boolean(),
})
export type VideoModelEntry = z.infer<typeof VideoModelEntrySchema>

/** 模型目录条目：四类模型的判别联合 */
export const ModelCatalogEntrySchema = z.discriminatedUnion('kind', [
  LlmModelEntrySchema,
  MultimodalModelEntrySchema,
  ImageModelEntrySchema,
  VideoModelEntrySchema,
])
export type ModelCatalogEntry = z.infer<typeof ModelCatalogEntrySchema>

/** 各环节默认模型与默认画质；null 表示尚未配置 */
export const ModelDefaultsSchema = z.object({
  [ModelSettingCapability.VIDEO_SCRIPT]: VideoClipModelIdSchema.nullable(),
  [ModelSettingCapability.VIDEO_ANALYSIS]: VideoClipModelIdSchema.nullable(),
  [ModelSettingCapability.PRODUCT_VIEWS]: VideoClipModelIdSchema.nullable(),
  [ModelSettingCapability.CLIP_GENERATION]: VideoClipModelIdSchema.nullable(),
  [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: VideoClipModelIdSchema.nullable(),
  clipResolution: z.enum(VideoClipResolution),
})
export type ModelDefaults = z.infer<typeof ModelDefaultsSchema>

const EXPECTED_KIND: Record<ModelSettingCapability, ModelKind> = {
  [ModelSettingCapability.VIDEO_SCRIPT]: ModelKind.LLM,
  [ModelSettingCapability.VIDEO_ANALYSIS]: ModelKind.LLM,
  [ModelSettingCapability.PRODUCT_VIEWS]: ModelKind.IMAGE,
  [ModelSettingCapability.CLIP_GENERATION]: ModelKind.VIDEO,
  [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: ModelKind.IMAGE,
}

/** 模型标识唯一、API 格式与类型匹配、默认模型类型必须匹配、默认画质被默认视频模型支持 */
function checkModelSettings(
  value: {
    models: readonly {
      id: string
      kind: ModelKind
      apiFormat: string
      resolutions?: readonly string[]
    }[]
    defaults: ModelDefaults
  },
  ctx: z.RefinementCtx,
): void {
  const modelById = new Map<string, (typeof value.models)[number]>()
  value.models.forEach((model, index) => {
    if (modelById.has(model.id))
      ctx.addIssue({
        code: 'custom',
        path: ['models', index, 'id'],
        message: `模型标识 ${model.id} 重复`,
      })
    modelById.set(model.id, model)
    const format = MODEL_API_FORMATS.find(item => item.id === model.apiFormat)
    if (format && !isApiFormatAllowedForKind(model.apiFormat, model.kind))
      ctx.addIssue({
        code: 'custom',
        path: ['models', index, 'apiFormat'],
        message: `「${format.label}」不能用于${MODEL_KIND_LABELS[model.kind]}`,
      })
  })

  for (const capability of Object.keys(EXPECTED_KIND) as ModelSettingCapability[]) {
    const id = value.defaults[capability]
    if (!id) continue
    const model = modelById.get(id)
    if (!model) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaults', capability],
        message: `默认模型 ${id} 不在模型目录中`,
      })
      continue
    }
    if (model.kind !== EXPECTED_KIND[capability])
      ctx.addIssue({
        code: 'custom',
        path: ['defaults', capability],
        message: `该环节需要 ${MODEL_KIND_LABELS[EXPECTED_KIND[capability]]}`,
      })
  }

  const clipModelId = value.defaults[ModelSettingCapability.CLIP_GENERATION]
  const clipModel = clipModelId ? modelById.get(clipModelId) : undefined
  if (clipModel?.kind === ModelKind.VIDEO && !clipModel.resolutions?.includes(value.defaults.clipResolution))
    ctx.addIssue({
      code: 'custom',
      path: ['defaults', 'clipResolution'],
      message: '默认画质必须被默认视频模型支持',
    })
}

/** 可保存的模型设置主体，不含密钥 */
export const ModelSettingsSchema = z
  .object({
    models: z.array(ModelCatalogEntrySchema),
    defaults: ModelDefaultsSchema,
  })
  .superRefine((value, ctx) => checkModelSettings(value, ctx))
export type ModelSettings = z.infer<typeof ModelSettingsSchema>

const apiKeyFields = {
  /** 留空沿用已保存的密钥 */
  apiKey: z.string().trim().max(MODEL_API_KEY_MAX).optional(),
  /** 显式清空该条目的已保存密钥；清空后条目缺少密钥会被拒绝保存 */
  clearApiKey: z.boolean().optional(),
}

/** 保存请求中的模型条目：目录字段加上该条目自己的密钥 */
export const UpdateModelCatalogEntrySchema = z.discriminatedUnion('kind', [
  LlmModelEntrySchema.extend(apiKeyFields),
  MultimodalModelEntrySchema.extend(apiKeyFields),
  ImageModelEntrySchema.extend(apiKeyFields),
  VideoModelEntrySchema.extend(apiKeyFields),
])
export type UpdateModelCatalogEntry = z.infer<typeof UpdateModelCatalogEntrySchema>

/** 保存模型设置；version 用于乐观锁 */
export const UpdateModelSettingsRequestSchema = z
  .object({
    models: z.array(UpdateModelCatalogEntrySchema),
    defaults: ModelDefaultsSchema,
    version: z.number().int().min(0),
  })
  .superRefine((value, ctx) => {
    checkModelSettings(value, ctx)
    value.models.forEach((model, index) => {
      if (model.clearApiKey && model.apiKey)
        ctx.addIssue({
          code: 'custom',
          path: ['models', index, 'apiKey'],
          message: '不能同时提交新密钥与清空标记',
        })
    })
  })
export type UpdateModelSettingsRequest = z.infer<typeof UpdateModelSettingsRequestSchema>

const apiKeyViewFields = {
  hasApiKey: z.boolean(),
  apiKeyMasked: z.string().nullable(),
}

/** 对外视图中的模型条目：只返回是否已配置密钥与末四位掩码 */
export const ModelCatalogEntryViewSchema = z.discriminatedUnion('kind', [
  LlmModelEntrySchema.extend(apiKeyViewFields),
  MultimodalModelEntrySchema.extend(apiKeyViewFields),
  ImageModelEntrySchema.extend(apiKeyViewFields),
  VideoModelEntrySchema.extend(apiKeyViewFields),
])
export type ModelCatalogEntryView = z.infer<typeof ModelCatalogEntryViewSchema>

/** 对外视图：模型条目（带密钥掩码）、默认模型与版本信息 */
export const ModelSettingsViewSchema = z.object({
  models: z.array(ModelCatalogEntryViewSchema),
  defaults: ModelDefaultsSchema,
  version: z.number().int().min(0),
  updatedAt: z.iso.datetime(),
})
export type ModelSettingsView = z.infer<typeof ModelSettingsViewSchema>

const endpointProbeShape = {
  apiFormat: z.enum(ModelApiFormat),
  endpoint: endpointSchema,
  endpointMode: z.enum(ModelEndpointMode),
  /** 测试或拉取已保存条目时提供；密钥留空会沿用该条目的已保存密钥 */
  modelId: VideoClipModelIdSchema.optional(),
  apiKey: z.string().trim().max(MODEL_API_KEY_MAX).optional(),
}

/** 连通性测试请求：只测请求体中的条目，不读写已保存配置 */
export const ModelConnectionTestRequestSchema = z.object(endpointProbeShape)
export type ModelConnectionTestRequest = z.infer<typeof ModelConnectionTestRequestSchema>

/** 连通性测试结果 */
export const ModelConnectionTestResultSchema = z.object({
  ok: z.boolean(),
  latencyMs: z.number().int().min(0),
  message: z.string(),
})
export type ModelConnectionTestResult = z.infer<typeof ModelConnectionTestResultSchema>

/** 拉取可用模型列表请求：与连通性测试使用相同的端点信息 */
export const ModelListRequestSchema = z.object(endpointProbeShape)
export type ModelListRequest = z.infer<typeof ModelListRequestSchema>

/** 拉取可用模型列表结果：失败时 models 为空，message 说明原因 */
export const ModelListResultSchema = z.object({
  models: z.array(z.string().trim().min(1)),
  message: z.string(),
})
export type ModelListResult = z.infer<typeof ModelListResultSchema>
