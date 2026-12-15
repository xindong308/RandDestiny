/**
 * @file 模型设置枚举
 * @description 定义可单独配置模型的环节、Agent 执行引擎、配置来源与连通性测试目标；前后端共用同一份取值。
 */

/** 可以单独指定模型或执行引擎的环节 */
export const ModelSettingCapability = {
  VIDEO_SCRIPT: 'video-script',
  VIDEO_ANALYSIS: 'video-analysis',
  PRODUCT_VIEWS: 'product-views',
} as const
export type ModelSettingCapability =
  (typeof ModelSettingCapability)[keyof typeof ModelSettingCapability]

/** Agent 执行引擎：本机 CLI */
export const AgentEngineId = {
  AGY: 'agy',
  CODEX: 'codex',
} as const
export type AgentEngineId = (typeof AgentEngineId)[keyof typeof AgentEngineId]

/** 某项配置的实际来源，用于在界面上说明改动是否真的生效 */
export const ModelSettingSource = {
  /** 数据库中的设置 */
  DATABASE: 'database',
  /** 环境变量 */
  ENV: 'env',
  /** 内置默认值 */
  DEFAULT: 'default',
} as const
export type ModelSettingSource = (typeof ModelSettingSource)[keyof typeof ModelSettingSource]

/** 连通性测试的目标 */
export const ModelConnectionTarget = {
  /** 自定义大模型（OpenAI 兼容接口） */
  CUSTOM_MODEL: 'custom-model',
  /** 本地 Mastra 服务 */
  MASTRA: 'mastra',
  /** 本地 ComfyUI */
  COMFYUI: 'comfyui',
} as const
export type ModelConnectionTarget =
  (typeof ModelConnectionTarget)[keyof typeof ModelConnectionTarget]
