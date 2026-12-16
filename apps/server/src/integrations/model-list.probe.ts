/**
 * @file 可用模型列表探测
 * @description 按 API 格式与请求地址拉取厂商的模型列表：OpenAI 系与 DashScope 系都走兼容模式 /models，返回模型 ID 数组与可读说明；失败时返回空列表与原因而不是抛错，前端据此保留手动填写。只读探测，不读也不写已保存的模型设置。
 */
import { z } from 'zod'
import {
  MODEL_CONNECTION_TEST_TIMEOUT_MS,
  type ModelListRequest,
  type ModelListResult,
} from '@knowframe/shared'
import { describeNetworkError } from './integration.error'
import { modelListUrl } from './model-endpoint'

const modelsResponseSchema = z.object({
  data: z.array(z.object({ id: z.string().trim().min(1) })),
})

function isTimeout(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  )
}

function describeStatus(status: number): string {
  if (status === 401 || status === 403) return `鉴权失败（HTTP ${status}），请检查 API key`
  if (status === 404) return '厂商没有提供模型列表接口（HTTP 404），请手动填写模型 ID'
  return `目标返回 HTTP ${status}，请手动填写模型 ID`
}

export async function listAvailableModels(input: ModelListRequest): Promise<ModelListResult> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (input.apiKey) headers.Authorization = `Bearer ${input.apiKey}`
  try {
    const response = await fetch(modelListUrl(input), {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(MODEL_CONNECTION_TEST_TIMEOUT_MS),
    })
    if (!response.ok) return { models: [], message: describeStatus(response.status) }
    const parsed = modelsResponseSchema.safeParse(await response.json())
    if (!parsed.success)
      return { models: [], message: '厂商返回的内容不是模型列表，请手动填写模型 ID' }
    const models = [...new Set(parsed.data.data.map(item => item.id))]
    return {
      models,
      message: models.length ? `已获取 ${models.length} 个模型` : '厂商没有返回任何模型，请手动填写模型 ID',
    }
  } catch (error) {
    return {
      models: [],
      message: isTimeout(error)
        ? `拉取模型列表超时（${MODEL_CONNECTION_TEST_TIMEOUT_MS}ms 内没有响应）`
        : `无法连接：${describeNetworkError(error)}`,
    }
  }
}
