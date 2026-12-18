/**
 * @file 模型设置常量
 * @description 定义可配置环节、模型 API 格式（允许的模型类型、默认请求地址与 base 模式标准路径）、字段长度上限与默认配置；默认配置不包含任何内置模型。
 */
import {
  ModelApiFormat,
  ModelEndpointMode,
  ModelKind,
  ModelSettingCapability,
} from '../enums/model-settings.enum'
import { VideoClipResolution } from '../enums/video-clip.enum'
import { VIDEO_CLIP_MODEL_ID_MAX } from './video-clip.constants'

/** 设置行的固定主键：全局只有一份模型设置 */
export const MODEL_SETTINGS_ID = 'model-settings'

/** 模型类型的可读文案，前后端共用 */
export const MODEL_KIND_LABELS: Record<ModelKind, string> = {
  [ModelKind.LLM]: '文本模型',
  [ModelKind.IMAGE]: '图像模型',
  [ModelKind.VIDEO]: '视频模型',
  [ModelKind.MULTIMODAL]: '多模态模型',
}

/** 各环节的展示文案、用途说明与所需模型类型 */
export const MODEL_SETTING_CAPABILITIES: readonly {
  id: ModelSettingCapability
  label: string
  hint: string
  kind: ModelKind
}[] = [
  {
    id: ModelSettingCapability.VIDEO_SCRIPT,
    label: '脚本生成',
    hint: '按创作想法或自备剧本写分镜与提示词',
    kind: ModelKind.LLM,
  },
  {
    id: ModelSettingCapability.VIDEO_ANALYSIS,
    label: '视频分析',
    hint: '拆解参考视频的剧本结构、运镜与节奏',
    kind: ModelKind.LLM,
  },
  {
    id: ModelSettingCapability.PRODUCT_VIEWS,
    label: '角色设定图',
    hint: '按角色人设生成正、侧、背三视图',
    kind: ModelKind.IMAGE,
  },
  {
    id: ModelSettingCapability.CLIP_GENERATION,
    label: '镜头生成',
    hint: '按分镜生成镜头视频素材',
    kind: ModelKind.VIDEO,
  },
  {
    id: ModelSettingCapability.SHOT_REFERENCE_IMAGE,
    label: '分镜参考图生成',
    hint: '按分镜与参考图生成该镜头的参考图',
    kind: ModelKind.IMAGE,
  },
]

/** 一种 API 格式：决定可用模型类型、新建时预填的请求地址与 base 模式拼接的路径 */
export interface ModelApiFormatInfo {
  id: ModelApiFormat
  label: string
  hint: string
  kind: ModelKind
  /** 新建条目时预填的请求地址（按完整 URL 填写） */
  defaultEndpoint: string
  /** base 模式下追加到请求地址后的标准路径 */
  path: string
}

/** 首版支持的 API 格式；新增协议只需增加格式与对应适配器分支 */
export const MODEL_API_FORMATS: readonly ModelApiFormatInfo[] = [
  {
    id: ModelApiFormat.OPENAI_CHAT,
    label: 'OpenAI Chat Completions 格式',
    hint: '文本模型走 /chat/completions，兼容 OpenAI、DeepSeek、百炼兼容模式等',
    kind: ModelKind.LLM,
    defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
    path: '/chat/completions',
  },
  {
    id: ModelApiFormat.OPENAI_IMAGES,
    label: 'OpenAI Images 格式',
    hint: '图像模型走 /images/generations，编辑走 /images/edits',
    kind: ModelKind.IMAGE,
    defaultEndpoint: 'https://api.openai.com/v1/images/generations',
    path: '/images/generations',
  },
  {
    id: ModelApiFormat.DASHSCOPE_IMAGE,
    label: 'DashScope 原生图像格式',
    hint: '百炼原生 multimodal-generation 接口，支持参考图与基于上一版编辑',
    kind: ModelKind.IMAGE,
    defaultEndpoint:
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    path: '/api/v1/services/aigc/multimodal-generation/generation',
  },
  {
    id: ModelApiFormat.DASHSCOPE_VIDEO,
    label: 'DashScope 异步视频格式',
    hint: '百炼视频任务：先创建任务，再轮询任务状态并下载结果',
    kind: ModelKind.VIDEO,
    defaultEndpoint:
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
    path: '/api/v1/services/aigc/video-generation/video-synthesis',
  },
]

/** 按标识查询 API 格式；未知格式返回 undefined */
export function modelApiFormatInfo(id: ModelApiFormat): ModelApiFormatInfo | undefined {
  return MODEL_API_FORMATS.find(item => item.id === id)
}

/** 某个模型类型可选的 API 格式；多模态模型沿用图像生成格式 */
export function modelApiFormatsOfKind(kind: ModelKind): readonly ModelApiFormatInfo[] {
  if (kind === ModelKind.MULTIMODAL)
    return MODEL_API_FORMATS.filter(item => item.id === ModelApiFormat.DASHSCOPE_IMAGE)
  return MODEL_API_FORMATS.filter(item => item.kind === kind)
}

/** 是否允许该 API 格式用于该模型类型；多模态模型只允许 OpenAI Chat Completions */
export function isApiFormatAllowedForKind(formatId: string, kind: ModelKind): boolean {
  return modelApiFormatsOfKind(kind).some(item => item.id === formatId)
}

/** 请求地址模式的可读文案 */
export const MODEL_ENDPOINT_MODES: readonly { id: ModelEndpointMode; label: string }[] = [
  { id: ModelEndpointMode.FULL, label: '完整 URL' },
  { id: ModelEndpointMode.BASE, label: '基址（按格式拼接路径）' },
]

/** 模型条目与请求地址的字段长度上限；模型标识沿用镜头标识格式 */
export const MODEL_LABEL_MAX = 80
export const MODEL_NAME_MAX = 200
export const MODEL_ENDPOINT_MAX = 500
export const MODEL_API_KEY_MAX = 400
export const MODEL_ID_MAX = VIDEO_CLIP_MODEL_ID_MAX

/** 密钥掩码保留的末位数量 */
export const MODEL_API_KEY_TAIL = 4

/** 连通性测试与模型列表拉取的超时时间 */
export const MODEL_CONNECTION_TEST_TIMEOUT_MS = 8_000

/** 未做任何配置时的默认值：没有模型，四个环节都未配置 */
export const DEFAULT_MODEL_SETTINGS = {
  models: [] as const,
  defaults: {
    [ModelSettingCapability.VIDEO_SCRIPT]: null,
    [ModelSettingCapability.VIDEO_ANALYSIS]: null,
    [ModelSettingCapability.PRODUCT_VIEWS]: null,
    [ModelSettingCapability.CLIP_GENERATION]: null,
    [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: null,
    clipResolution: VideoClipResolution.P720,
  },
}
