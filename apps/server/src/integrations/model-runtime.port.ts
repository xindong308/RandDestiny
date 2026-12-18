/**
 * @file 云端模型运行时配置接口
 * @description 定义接入层读取当前模型条目（API 格式、请求地址、地址模式与逐模型密钥）的只读接口与注入标识；业务模块提供实现，适配器只依赖此接口，不反向依赖业务模块。返回 null 表示尚未配置，由调用方转换为可读错误。
 */
import type {
  ModelApiFormat,
  ModelEndpointMode,
  ModelSettingCapability,
  VideoClipResolution,
} from '@knowframe/shared'

export const MODEL_RUNTIME = Symbol('MODEL_RUNTIME')

/** 一次调用所需的端点信息，apiKey 仅在后端使用 */
export interface ModelEndpointConfig {
  apiFormat: ModelApiFormat
  /** 完整请求地址（full 模式）或基址（base 模式） */
  endpoint: string
  endpointMode: ModelEndpointMode
  apiKey: string
}

export interface AgentModelConfig extends ModelEndpointConfig {
  id: string
  label: string
  /** 厂商侧的模型 ID */
  model: string
}

export interface ImageModelConfig extends ModelEndpointConfig {
  id: string
  label: string
  model: string
  /** 编辑时使用的厂商模型名；为空表示沿用 model */
  editModel: string | null
  supportsReferenceImages: boolean
  supportsEdit: boolean
}

export interface VideoModelConfig extends ModelEndpointConfig {
  id: string
  label: string
  model: string
  resolutions: readonly VideoClipResolution[]
  maxDurationSec: number
  maxReferenceImages: number
  supportsFirstFrame: boolean
  supportsAudio: boolean
}

/** 接入层只读的运行时模型配置；同步方法读取最近一次加载结果 */
export interface ModelRuntime {
  currentAgentModel(capability: ModelSettingCapability): AgentModelConfig | null
  /** 传模型标识时按标识取（执行中的任务沿用提交时的模型），为空时取当前默认图像模型 */
  productViewModel(modelId?: string | null): Promise<ImageModelConfig>
  currentProductViewModel(): ImageModelConfig | null
  /** 分镜参考图的图像模型；为空时取当前默认的分镜参考图（图像）模型 */
  shotReferenceViewModel(modelId?: string | null): Promise<ImageModelConfig>
  currentShotReferenceViewModel(): ImageModelConfig | null
  /** 传入模型标识时取该模型；为空时取默认视频模型 */
  currentClipModel(modelId: string | null): VideoModelConfig | null
  /** 按模型标识取视频模型；视频任务轮询与重试时使用 */
  currentVideoModel(modelId: string): VideoModelConfig | null
}
