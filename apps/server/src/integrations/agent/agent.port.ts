/**
 * @file Agent 能力接口
 * @description 定义短剧脚本编写、视频分析、角色设定图生成等 Agent 能力的接口与注入 token；业务模块只依赖此接口，具体实现（mock、Mastra、自定义大模型等）由 AgentModule 按配置注入，每项能力可使用不同的执行引擎。另定义适配器读取的运行时模型配置来源，使引擎与自定义模型在每次调用时解析，而不是在启动时固化。
 */
import type { AgentEngineId } from '@knowframe/shared'
import type { EngineInfo, ImageAsset } from '../integration.types'

export const AGENT_PORT = Symbol('AGENT_PORT')

export interface DraftVideoScriptInput {
  /** 幂等键：相同键的重复调用复用同一次 Agent 运行的结果 */
  idempotencyKey: string
  prompt: string
  /** 返回结果必须符合的 JSON Schema */
  outputSchema: Record<string, unknown>
  /** 参考图片，Agent 需要查看它再写脚本 */
  image?: ImageAsset
  timeoutMs: number
}

export interface DraftVideoScriptResult {
  /** Agent 返回的结构化草稿，未经业务规范化，由调用方校验 */
  draft: Record<string, unknown>
  engine: string
  durationMs: number
}

export interface AnalyzeVideoInput {
  /** 幂等键：相同键的重复调用复用同一次 Agent 运行的结果 */
  idempotencyKey: string
  prompt: string
  /** 返回结果必须符合的 JSON Schema */
  outputSchema: Record<string, unknown>
  /** 按时间顺序抽取的关键帧，提示词中说明各帧对应的时间点 */
  frames: ImageAsset[]
  timeoutMs: number
}

export interface StructuredOutputResult {
  /** Agent 返回的结构化结果，未经业务校验，由调用方校验 */
  output: Record<string, unknown>
  engine: string
  durationMs: number
}

export interface GenerateProductViewsInput {
  /** 幂等键：相同键的重复调用复用同一次 Agent 运行的结果 */
  idempotencyKey: string
  /** 角色设定说明（角色名、人设、用户文案与 Agent 对参考图片的描述） */
  productDescription: string
  /** 用户上传的参考图片 */
  productImage?: ImageAsset
  /** 当前选用的设定图；有修改意见时表示在这张图的基础上调整 */
  previousSheet?: ImageAsset
  /** 人工给出的修改意见 */
  note?: string
  timeoutMs: number
}

export interface GenerateProductViewsResult {
  /** 三视图设定图：同一张横向画布上从左到右画出正面、侧面、背面 */
  image: ImageAsset
  engine: string
  durationMs: number
}

/** Agent 能力，每项能力可配置不同的执行引擎 */
export const AgentCapability = {
  VIDEO_SCRIPT: 'video-script',
  VIDEO_ANALYSIS: 'video-analysis',
  /** 生成产品三视图设定图（一张图内画出正、侧、背面） */
  PRODUCT_VIEWS: 'product-views',
} as const
export type AgentCapability = (typeof AgentCapability)[keyof typeof AgentCapability]

export interface AgentPort {
  /** 当前使用的 Agent 服务 */
  readonly engine: EngineInfo
  /** 某项能力实际使用的执行引擎 */
  engineOf(capability: AgentCapability): EngineInfo
  /** 根据提示词（和参考图片）编写短剧脚本，返回符合 outputSchema 的结构化结果 */
  draftVideoScript(input: DraftVideoScriptInput): Promise<DraftVideoScriptResult>
  /** 查看关键帧与视频信息，返回符合 outputSchema 的分析结果 */
  analyzeVideo(input: AnalyzeVideoInput): Promise<StructuredOutputResult>
  /** 依据角色人设与参考图片生成一张角色外观设定图，供镜头生成时作为角色一致性的参考图 */
  generateProductViews(input: GenerateProductViewsInput): Promise<GenerateProductViewsResult>
}

/** 自定义大模型配置；密钥只在后端使用，不对外返回明文 */
export interface AgentCustomModelConfig {
  enabled: boolean
  baseUrl: string | null
  model: string | null
  apiKey: string | null
}

/** 运行时模型配置的注入 token：业务模块用 @Global() 提供实现，接入层只依赖此符号与接口，不反向依赖业务模块 */
export const AGENT_MODEL_RUNTIME = Symbol('AGENT_MODEL_RUNTIME')

/**
 * 运行时模型配置来源：适配器每次调用时读取，避免持有启动时的引擎快照。
 * 接口同步返回，供无法等待 IO 的 engineOf 使用（读取最近一次加载到的配置）。
 */
export interface AgentModelRuntime {
  /** 全局默认的本机执行引擎 */
  currentDefaultEngine(): AgentEngineId
  /** 某项能力实际使用的执行引擎（已解析「跟随全局默认」） */
  currentEngineOf(capability: AgentCapability): AgentEngineId
  /** 某项能力的自定义大模型配置；未启用时 enabled 为 false */
  currentCustomModel(capability: AgentCapability): AgentCustomModelConfig
}
