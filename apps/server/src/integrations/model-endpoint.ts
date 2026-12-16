/**
 * @file 模型端点解析
 * @description 按模型条目的 API 格式与地址模式得到实际请求地址：full 模式原样使用，base 模式追加该格式的标准路径；并从已知路径反推厂商根地址，供 /models 探测、图像编辑与任务轮询复用。纯函数，不做网络请求。
 */
import {
  ModelApiFormat,
  ModelEndpointMode,
  modelApiFormatInfo,
  type ModelConnectionTestRequest,
} from '@knowframe/shared'

/** 端点解析所需的字段；运行时配置与探测请求都满足该形状 */
export interface ModelEndpointInput {
  apiFormat: ModelApiFormat
  endpoint: string
  endpointMode: ModelEndpointMode
}

/** 已知的完整路径后缀，按长度从长到短匹配，便于反推根地址 */
const KNOWN_SUFFIXES = [
  '/api/v1/services/aigc/multimodal-generation/generation',
  '/api/v1/services/aigc/text2image/image-synthesis',
  '/api/v1/services/aigc/video-generation/video-synthesis',
  '/compatible-mode/v1/models',
  '/compatible-mode/v1',
  '/chat/completions',
  '/images/generations',
  '/images/edits',
  '/models',
] as const

function trimSlash(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

/** 是否为 DashScope 系格式（原生图像或异步视频） */
export function isDashscopeFormat(apiFormat: ModelApiFormat): boolean {
  return (
    apiFormat === ModelApiFormat.DASHSCOPE_IMAGE ||
    apiFormat === ModelApiFormat.DASHSCOPE_VIDEO
  )
}

/**
 * 拼接标准路径：地址已包含该路径时不再重复；
 * base 已写到 /api/v1 而格式路径也以 /api/v1 开头时，去掉重复的一段。
 */
function joinPath(base: string, path: string): string {
  const normalized = trimSlash(base)
  if (normalized.endsWith(path)) return normalized
  if (path.startsWith('/api/v1/') && normalized.toLowerCase().endsWith('/api/v1'))
    return `${normalized.slice(0, -'/api/v1'.length)}${path}`
  return `${normalized}${path}`
}

/** 实际请求地址：full 原样使用，base 追加该格式的标准路径 */
export function modelRequestUrl(input: ModelEndpointInput): string {
  const endpoint = trimSlash(input.endpoint)
  if (input.endpointMode === ModelEndpointMode.FULL) return endpoint
  const path = modelApiFormatInfo(input.apiFormat)?.path
  return path ? joinPath(endpoint, path) : endpoint
}

/** 厂商根地址：去掉已知的服务路径与末尾 /api/v1，用于拼 /models 与任务查询 */
export function modelApiRoot(input: ModelEndpointInput): string {
  let root = trimSlash(input.endpoint)
  for (const suffix of KNOWN_SUFFIXES) {
    if (root.endsWith(suffix)) {
      root = root.slice(0, -suffix.length)
      break
    }
  }
  return trimSlash(root.replace(/\/api\/v1$/i, ''))
}

/** 拉取或探测模型列表的地址：OpenAI 系走 /models，DashScope 系走兼容模式 /models */
export function modelListUrl(input: ModelEndpointInput): string {
  const endpoint = trimSlash(input.endpoint)
  // 用户可能已经把兼容模式基址或完整列表地址填进请求地址，这里不再重复拼接
  if (endpoint.endsWith('/compatible-mode/v1')) return `${endpoint}/models`
  if (endpoint.endsWith('/compatible-mode/v1/models')) return endpoint
  const root = modelApiRoot(input)
  return isDashscopeFormat(input.apiFormat)
    ? `${root}/compatible-mode/v1/models`
    : `${root}/models`
}

/** DashScope 图像无参考图时使用文生图端点；其他格式沿用生成地址本身 */
export function imageText2ImageUrl(input: ModelEndpointInput): string {
  if (input.apiFormat !== ModelApiFormat.DASHSCOPE_IMAGE) return modelRequestUrl(input)
  return `${modelApiRoot(input)}/api/v1/services/aigc/text2image/image-synthesis`
}

/** 图像编辑地址：能从生成地址替换路径就替换，否则退回厂商根地址下的 /images/edits */
export function imageEditUrl(input: ModelEndpointInput): string {
  const generation = modelRequestUrl(input)
  if (generation.endsWith('/images/generations'))
    return generation.replace(/\/images\/generations$/, '/images/edits')
  try {
    return `${new URL(generation).origin}/images/edits`
  } catch {
    return `${modelApiRoot(input)}/images/edits`
  }
}

/** 连通性测试与模型列表请求共用的端点形状 */
export type ModelProbeEndpoint = Pick<
  ModelConnectionTestRequest,
  'apiFormat' | 'endpoint' | 'endpointMode'
>
