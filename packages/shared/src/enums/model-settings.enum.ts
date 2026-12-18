/**
 * @file 模型设置枚举
 * @description 定义模型类型、可单独配置模型的环节、模型 API 格式与请求地址模式；前后端共用同一份取值，不再有厂商连接或厂商预设。
 */

/** 模型类型：文本大模型、图像模型、视频模型与多模态模型 */
export const ModelKind = {
  LLM: 'llm',
  IMAGE: 'image',
  VIDEO: 'video',
  MULTIMODAL: 'multimodal',
} as const
export type ModelKind = (typeof ModelKind)[keyof typeof ModelKind]

/** 可以单独指定默认模型的环节 */
export const ModelSettingCapability = {
  VIDEO_SCRIPT: 'video-script',
  VIDEO_ANALYSIS: 'video-analysis',
  PRODUCT_VIEWS: 'product-views',
  CLIP_GENERATION: 'clip-generation',
  SHOT_REFERENCE_IMAGE: 'shot-reference-image',
} as const
export type ModelSettingCapability =
  (typeof ModelSettingCapability)[keyof typeof ModelSettingCapability]

/** 模型 API 格式：决定请求协议、base 模式下拼接的标准路径与可用的模型类型 */
export const ModelApiFormat = {
  OPENAI_CHAT: 'openai-chat-completions',
  OPENAI_IMAGES: 'openai-images',
  DASHSCOPE_IMAGE: 'dashscope-image',
  DASHSCOPE_VIDEO: 'dashscope-video',
} as const
export type ModelApiFormat = (typeof ModelApiFormat)[keyof typeof ModelApiFormat]

/** 请求地址模式：full 按原样请求，base 由系统按格式拼接标准路径 */
export const ModelEndpointMode = {
  FULL: 'full',
  BASE: 'base',
} as const
export type ModelEndpointMode = (typeof ModelEndpointMode)[keyof typeof ModelEndpointMode]
