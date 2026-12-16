/**
 * @file 模型连接探测
 * @description 用请求体中的 API 格式、请求地址与密钥发起一次轻量探测：OpenAI 系与 DashScope 图像探兼容模式 /models，DashScope 视频探任务查询接口；超时 8 秒，失败返回可读原因而不是抛错。只读探测，不读也不写已保存的模型设置。
 */
import {
  MODEL_CONNECTION_TEST_TIMEOUT_MS,
  ModelApiFormat,
  type ModelConnectionTestRequest,
  type ModelConnectionTestResult,
} from '@knowframe/shared'
import { describeNetworkError } from './integration.error'
import { modelApiRoot, modelListUrl } from './model-endpoint'

/** DashScope 的任务查询需要一个任务 id；用不存在的全零 id 只验证地址与鉴权 */
const PROBE_TASK_ID = '00000000-0000-0000-0000-000000000000'

/** fetch 超时抛出的是 DOMException，跨 realm 时 instanceof Error 不成立，按 name 判断 */
function isTimeout(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  )
}

function probeUrl(input: ModelConnectionTestRequest): string {
  if (input.apiFormat === ModelApiFormat.DASHSCOPE_VIDEO)
    return `${modelApiRoot(input)}/api/v1/tasks/${PROBE_TASK_ID}`
  return modelListUrl(input)
}

/** DashScope 视频的任务查询接口对不存在的任务返回 404，说明地址与鉴权都可用 */
function isSuccess(apiFormat: ModelApiFormat, status: number): boolean {
  if (status >= 200 && status < 300) return true
  return apiFormat === ModelApiFormat.DASHSCOPE_VIDEO && status === 404
}

function describeResult(apiFormat: ModelApiFormat, status: number, ok: boolean): string {
  if (ok) return status === 404 ? '连接成功（任务查询接口可访问）' : `连接成功（HTTP ${status}）`
  if (status === 401 || status === 403) return `鉴权失败（HTTP ${status}），请检查 API key`
  if (status === 404) return '接口不存在（HTTP 404），请检查请求地址或地址模式'
  return `目标返回 HTTP ${status}`
}

export async function probeModelConnection(
  input: ModelConnectionTestRequest,
): Promise<ModelConnectionTestResult> {
  const startedAt = Date.now()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (input.apiKey) headers.Authorization = `Bearer ${input.apiKey}`
  try {
    const response = await fetch(probeUrl(input), {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(MODEL_CONNECTION_TEST_TIMEOUT_MS),
    })
    const latencyMs = Date.now() - startedAt
    const ok = isSuccess(input.apiFormat, response.status)
    return { ok, latencyMs, message: describeResult(input.apiFormat, response.status, ok) }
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
