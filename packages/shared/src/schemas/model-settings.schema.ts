/**
 * @file 模型设置 schema
 * @description 定义模型设置的保存结构、更新请求、对外视图（密钥只返回掩码）与连通性测试的请求和结果；引擎取值、地址协议、模型标识格式与目录唯一性都在这里校验。
 */
import { z } from 'zod'
import {
  AgentEngineId,
  ModelConnectionTarget,
  ModelSettingCapability,
  ModelSettingSource,
} from '../enums/model-settings.enum'
import { VideoClipResolution } from '../enums/video-clip.enum'
import {
  CUSTOM_MODEL_API_KEY_MAX,
  CUSTOM_MODEL_BASE_URL_MAX,
  CUSTOM_MODEL_NAME_MAX,
} from '../constants/model-settings.constants'
import {
  VIDEO_CLIP_MODEL_ID_MAX,
  VIDEO_CLIP_MODEL_ID_PATTERN,
  VIDEO_CLIP_MODEL_LABEL_MAX,
  VIDEO_CLIP_MODEL_RESOLUTIONS_MAX,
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

/** 镜头模型标识：小写字母或数字开头，只含小写字母、数字与连字符 */
export const VideoClipModelIdSchema = z
  .string()
  .trim()
  .max(VIDEO_CLIP_MODEL_ID_MAX)
  .regex(VIDEO_CLIP_MODEL_ID_PATTERN, '模型标识只能包含小写字母、数字与连字符')

/** 目录中的一个镜头模型条目 */
export const VideoClipModelEntrySchema = z.object({
  id: VideoClipModelIdSchema,
  label: z.string().trim().min(1).max(VIDEO_CLIP_MODEL_LABEL_MAX),
  /** 该模型支持的画质，提交镜头生成时按此校验 */
  resolutions: z.array(z.enum(VideoClipResolution)).min(1).max(VIDEO_CLIP_MODEL_RESOLUTIONS_MAX),
})
export type VideoClipModelEntryInput = z.infer<typeof VideoClipModelEntrySchema>

/** 各环节选择的引擎；null 表示跟随全局默认 */
export const ModelEngineSelectionSchema = z.object({
  [ModelSettingCapability.VIDEO_SCRIPT]: z.enum(AgentEngineId).nullable(),
  [ModelSettingCapability.VIDEO_ANALYSIS]: z.enum(AgentEngineId).nullable(),
  [ModelSettingCapability.PRODUCT_VIEWS]: z.enum(AgentEngineId).nullable(),
})
export type ModelEngineSelection = z.infer<typeof ModelEngineSelectionSchema>

const httpUrlSchema = z
  .string()
  .trim()
  .max(CUSTOM_MODEL_BASE_URL_MAX)
  .refine(isHttpUrl, '需要 http:// 或 https:// 开头且不含用户名密码的地址')

/** 某个环节的自定义大模型配置；非 null 即表示该环节走自定义模型 */
export const CustomModelConfigSchema = z.object({
  baseUrl: httpUrlSchema,
  model: z.string().trim().min(1).max(CUSTOM_MODEL_NAME_MAX),
})
export type CustomModelConfig = z.infer<typeof CustomModelConfigSchema>

/** 可走自定义模型的环节（角色设定图需要本地生图，不在此列） */
export const CustomModelCapability = {
  VIDEO_SCRIPT: ModelSettingCapability.VIDEO_SCRIPT,
  VIDEO_ANALYSIS: ModelSettingCapability.VIDEO_ANALYSIS,
} as const
export type CustomModelCapability =
  (typeof CustomModelCapability)[keyof typeof CustomModelCapability]

/** 各环节的自定义大模型配置；null 表示该环节使用本地引擎 */
export const ModelCustomModelsSchema = z.object({
  [CustomModelCapability.VIDEO_SCRIPT]: CustomModelConfigSchema.nullable(),
  [CustomModelCapability.VIDEO_ANALYSIS]: CustomModelConfigSchema.nullable(),
})
export type ModelCustomModels = z.infer<typeof ModelCustomModelsSchema>

/** 目录内的模型标识不能重复 */
function checkClipModels(clipModels: readonly { id: string }[], ctx: z.RefinementCtx): void {
  const seen = new Set<string>()
  clipModels.forEach((model, index) => {
    if (seen.has(model.id))
      ctx.addIssue({
        code: 'custom',
        path: ['clipModels', index, 'id'],
        message: `模型标识 ${model.id} 重复`,
      })
    seen.add(model.id)
  })
}

const modelSettingsShape = {
  defaultEngine: z.enum(AgentEngineId),
  engines: ModelEngineSelectionSchema,
  customModels: ModelCustomModelsSchema,
  clipModels: z.array(VideoClipModelEntrySchema).min(1),
}

/** 可保存的模型设置主体，不含密钥 */
export const ModelSettingsSchema = z
  .object(modelSettingsShape)
  .superRefine((value, ctx) => checkClipModels(value.clipModels, ctx))
export type ModelSettings = z.infer<typeof ModelSettingsSchema>

/** 保存模型设置；version 用于乐观锁，apiKey 留空表示沿用已保存的密钥 */
export const UpdateModelSettingsRequestSchema = z
  .object({
    ...modelSettingsShape,
    version: z.number().int().min(0),
    /** 新密钥；留空或省略表示沿用原值 */
    apiKey: z.string().trim().max(CUSTOM_MODEL_API_KEY_MAX).optional(),
    /** 明确清空已保存的密钥 */
    clearApiKey: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    checkClipModels(value.clipModels, ctx)
    if (value.clearApiKey && value.apiKey)
      ctx.addIssue({
        code: 'custom',
        path: ['apiKey'],
        message: '不能同时提交新密钥与清空标记',
      })
  })
export type UpdateModelSettingsRequest = z.infer<typeof UpdateModelSettingsRequestSchema>

/** 每一项配置的实际来源 */
export const ModelSettingSourceMapSchema = z.object({
  defaultEngine: z.enum(ModelSettingSource),
  [ModelSettingCapability.VIDEO_SCRIPT]: z.enum(ModelSettingSource),
  [ModelSettingCapability.VIDEO_ANALYSIS]: z.enum(ModelSettingSource),
  [ModelSettingCapability.PRODUCT_VIEWS]: z.enum(ModelSettingSource),
  clipModels: z.enum(ModelSettingSource),
})
export type ModelSettingSourceMap = z.infer<typeof ModelSettingSourceMapSchema>

/** 对外视图：密钥只返回掩码与是否已配置 */
export const ModelSettingsViewSchema = z.object({
  defaultEngine: z.enum(AgentEngineId),
  engines: ModelEngineSelectionSchema,
  customModels: ModelCustomModelsSchema,
  /** 是否已保存自定义模型的 API key（全部自定义模型共用一把） */
  hasApiKey: z.boolean(),
  /** 已保存密钥的掩码，只保留末四位 */
  apiKeyMasked: z.string().nullable(),
  clipModels: z.array(VideoClipModelEntrySchema),
  version: z.number().int().min(0),
  updatedAt: z.iso.datetime(),
  sources: ModelSettingSourceMapSchema,
})
export type ModelSettingsView = z.infer<typeof ModelSettingsViewSchema>

/** 连通性测试请求：只测请求体里的值，不读也不改已保存的配置 */
export const ModelConnectionTestRequestSchema = z
  .object({
    target: z.enum(ModelConnectionTarget),
    baseUrl: httpUrlSchema,
    apiKey: z.string().trim().max(CUSTOM_MODEL_API_KEY_MAX).optional(),
    model: z.string().trim().max(CUSTOM_MODEL_NAME_MAX).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.target !== ModelConnectionTarget.CUSTOM_MODEL) return
    if (!value.model)
      ctx.addIssue({ code: 'custom', path: ['model'], message: '测试自定义模型时必须填写模型名' })
  })
export type ModelConnectionTestRequest = z.infer<typeof ModelConnectionTestRequestSchema>

/** 连通性测试结果 */
export const ModelConnectionTestResultSchema = z.object({
  ok: z.boolean(),
  latencyMs: z.number().int().min(0),
  message: z.string(),
})
export type ModelConnectionTestResult = z.infer<typeof ModelConnectionTestResultSchema>
