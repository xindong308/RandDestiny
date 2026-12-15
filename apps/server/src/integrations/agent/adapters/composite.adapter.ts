/**
 * @file Agent 组合适配器
 * @description 按能力分派 Agent 调用：脚本与视频分析在自定义大模型启用（且地址与模型名齐备）时交给 OpenAI 兼容适配器，其余情况（含角色设定图）交给 AGENT_PROVIDER 选出的适配器；engine / engineOf 如实反映当前实际使用的实现。分派在每次调用时按运行时配置判断，未启用自定义模型时行为与原适配器完全一致。
 */
import type { EngineInfo } from '../../integration.types'
import {
  AgentCapability,
  type AgentModelRuntime,
  type AgentPort,
  type AnalyzeVideoInput,
  type DraftVideoScriptInput,
  type DraftVideoScriptResult,
  type GenerateProductViewsInput,
  type GenerateProductViewsResult,
  type StructuredOutputResult,
} from '../agent.port'
import { OpenAiCompatibleAgentAdapter } from './openai-compatible.adapter'

export interface CompositeAgentAdapterOptions {
  /** AGENT_PROVIDER 选出的适配器：mock 或 Mastra */
  delegate: AgentPort
  /** 运行时模型配置：每次调用时读取 */
  runtime: AgentModelRuntime
}

export class CompositeAgentAdapter implements AgentPort {
  private readonly custom: OpenAiCompatibleAgentAdapter

  constructor(private readonly options: CompositeAgentAdapterOptions) {
    this.custom = new OpenAiCompatibleAgentAdapter({
      resolveConfig: capability => this.options.runtime.currentCustomModel(capability),
    })
  }

  get engine(): EngineInfo {
    return this.options.delegate.engine
  }

  engineOf(capability: AgentCapability): EngineInfo {
    return this.usesCustomModel(capability)
      ? this.custom.engineOf(capability)
      : this.options.delegate.engineOf(capability)
  }

  draftVideoScript(input: DraftVideoScriptInput): Promise<DraftVideoScriptResult> {
    return this.usesCustomModel(AgentCapability.VIDEO_SCRIPT)
      ? this.custom.draftVideoScript(input)
      : this.options.delegate.draftVideoScript(input)
  }

  analyzeVideo(input: AnalyzeVideoInput): Promise<StructuredOutputResult> {
    return this.usesCustomModel(AgentCapability.VIDEO_ANALYSIS)
      ? this.custom.analyzeVideo(input)
      : this.options.delegate.analyzeVideo(input)
  }

  /** 角色设定图需要本机生图能力，自定义大模型不接管 */
  generateProductViews(input: GenerateProductViewsInput): Promise<GenerateProductViewsResult> {
    return this.options.delegate.generateProductViews(input)
  }

  private usesCustomModel(capability: AgentCapability): boolean {
    if (capability === AgentCapability.PRODUCT_VIEWS) return false
    const custom = this.options.runtime.currentCustomModel(capability)
    return custom.enabled && Boolean(custom.baseUrl) && Boolean(custom.model)
  }
}
