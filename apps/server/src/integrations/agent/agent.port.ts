/**
 * @file Agent 能力接口
 * @description 定义短剧脚本编写与视频分析两项文本模型能力的接口与注入 token；业务模块只依赖此接口，具体实现（OpenAI 兼容适配器或 mock）由 AgentModule 注入。角色设定图已拆到独立的图像生成端口，不在本接口内。
 */
import type { ModelSettingCapability } from '@knowframe/shared'
import type { EngineInfo, ImageAsset } from '../integration.types'

export const AGENT_PORT = Symbol('AGENT_PORT')

export interface DraftVideoScriptInput {
  /** 幂等键：相同键的重复调用复用同一次 Agent 运行的结果 */
  idempotencyKey: string
  prompt: string
  /** 返回结果必须符合的 JSON Schema */
  outputSchema: Record<string, unknown>
  /** 参考图片，模型需要查看它再写脚本 */
  image?: ImageAsset
  timeoutMs: number
}

export interface DraftVideoScriptResult {
  /** 模型返回的结构化草稿，未经业务规范化，由调用方校验 */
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
  /** 模型返回的结构化结果，未经业务校验，由调用方校验 */
  output: Record<string, unknown>
  engine: string
  durationMs: number
}

/** 文本模型承担的能力；值沿用模型设置中的环节标识 */
export const AgentCapability = {
  VIDEO_SCRIPT: 'video-script',
  VIDEO_ANALYSIS: 'video-analysis',
} as const satisfies Record<string, ModelSettingCapability>
export type AgentCapability = (typeof AgentCapability)[keyof typeof AgentCapability]

export interface AgentPort {
  /** 当前使用的 Agent 实现 */
  readonly engine: EngineInfo
  /** 某项能力实际使用的模型信息 */
  engineOf(capability: AgentCapability): EngineInfo
  /** 根据提示词（和参考图片）编写短剧脚本，返回符合 outputSchema 的结构化结果 */
  draftVideoScript(input: DraftVideoScriptInput): Promise<DraftVideoScriptResult>
  /** 查看关键帧与视频信息，返回符合 outputSchema 的分析结果 */
  analyzeVideo(input: AnalyzeVideoInput): Promise<StructuredOutputResult>
}
