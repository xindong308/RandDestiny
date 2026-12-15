/**
 * @file 模型连接探测
 * @description 用请求体中的目标与地址发起一次轻量 GET 探测：自定义模型探 /models（带 Bearer），Mastra 探 /health，ComfyUI 探 /queue；超时 8 秒，失败返回可读原因而不是抛错。只读探测，不读也不写已保存的模型设置。
 */
import {
  MODEL_CONNECTION_TEST_TIMEOUT_MS,
  ModelConnectionTarget,
  type ModelConnectionTestRequest,
  type ModelConnectionTestResult,
} from '@knowframe/shared'
import { describeNetworkError } from './integration.error'

const PROBE_PATHS: Record<ModelConnectionTarget, string> = {
  [ModelConnectionTarget.CUSTOM_MODEL]: '/models',
  [ModelConnectionTarget.MASTRA]: '/health',
  [ModelConnectionTarget.COMFYUI]: '/queue',
}

/** fetch 超时抛出的是 DOMException，跨 realm 时 instanceof Error 不成立，按 name 判断 */
function isTimeout(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  )
}

function describeFailure(target: ModelConnectionTarget, status: number): string {
  if (status === 401 || status === 403) return `鉴权失败（HTTP ${status}），请检查 API key`
  if (status === 404) return `接口不存在（HTTP 404），请检查地址是否指向${targetLabel(target)}`
  return `目标返回 HTTP ${status}`
}

function targetLabel(target: ModelConnectionTarget): string {
  switch (target) {
    case ModelConnectionTarget.CUSTOM_MODEL:
      return '提供 /models 的 OpenAI 兼容接口'
    case ModelConnectionTarget.MASTRA:
      return 'Mastra 服务'
    case ModelConnectionTarget.COMFYUI:
      return 'ComfyUI 服务'
  }
}

export async function probeModelConnection(
  input: ModelConnectionTestRequest,
): Promise<ModelConnectionTestResult> {
  const startedAt = Date.now()
  const baseUrl = input.baseUrl.replace(/\/+$/, '')
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (input.target === ModelConnectionTarget.CUSTOM_MODEL && input.apiKey) {
    headers.Authorization = `Bearer ${input.apiKey}`
  }
  try {
    const response = await fetch(`${baseUrl}${PROBE_PATHS[input.target]}`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(MODEL_CONNECTION_TEST_TIMEOUT_MS),
    })
    const latencyMs = Date.now() - startedAt
    return response.ok
      ? { ok: true, latencyMs, message: `连接成功（HTTP ${response.status}）` }
      : { ok: false, latencyMs, message: describeFailure(input.target, response.status) }
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      message: isTimeout(error)
        ? `连接超时（${MODEL_CONNECTION_TEST_TIMEOUT_MS}ms 内没有响应）`
        : `无法连接：${describeNetworkError(error)}`,
    }
  }
}
