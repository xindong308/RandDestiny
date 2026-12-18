/**
 * @file 模型设置请求函数测试
 * @description 用替身 request 验证保存、测试与拉取模型列表的路径、方法与共享 schema，并确认拉取失败时错误向上抛出、由调用方兜底为空列表；不发起真实请求。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ModelApiFormat,
  ModelConnectionTestResultSchema,
  ModelEndpointMode,
  ModelListResultSchema,
  ModelSettingsViewSchema,
  type ModelListRequest,
} from '@knowframe/shared'
import { fetchAvailableModels, saveModelSettings, testModelConnection } from './model-settings.api'

const requestMock = vi.fn()

vi.mock('@/lib/request', () => ({
  request: (...args: unknown[]) => requestMock(...args),
  ApiError: class ApiError extends Error {
    status: number
    constructor(status: number, message: string) {
      super(message)
      this.status = status
    }
  },
}))

const listRequest: ModelListRequest = {
  apiFormat: ModelApiFormat.OPENAI_CHAT,
  endpoint: 'https://api.openai.com/v1',
  endpointMode: ModelEndpointMode.BASE,
  apiKey: 'sk-test',
}

describe('模型设置请求函数', () => {
  beforeEach(() => {
    requestMock.mockReset()
  })

  it('拉取模型列表使用 POST 与共享 schema', async () => {
    requestMock.mockResolvedValue({ models: ['gpt-4o-mini'], message: '' })
    const result = await fetchAvailableModels(listRequest)
    expect(result.models).toEqual(['gpt-4o-mini'])
    expect(requestMock).toHaveBeenCalledWith('/model-settings/available-models', {
      method: 'POST',
      body: listRequest,
      schema: ModelListResultSchema,
    })
  })

  it('拉取失败时错误向上抛出，调用方据此兜底为空列表', async () => {
    requestMock.mockRejectedValue(new Error('network down'))
    await expect(fetchAvailableModels(listRequest)).rejects.toThrow('network down')
  })

  it('保存设置使用 PUT 与视图 schema', async () => {
    requestMock.mockResolvedValue({})
    await saveModelSettings({
      models: [],
      defaults: {
        'video-script': null,
        'video-analysis': null,
        'product-views': null,
        'clip-generation': null,
        'shot-reference-image': null,
        clipResolution: '720P',
      },
      version: 0,
    })
    expect(requestMock).toHaveBeenCalledWith('/model-settings', {
      method: 'PUT',
      body: expect.objectContaining({ version: 0 }),
      schema: ModelSettingsViewSchema,
    })
  })

  it('保存失败时错误向上抛出，由面板决定是否重新加载', async () => {
    requestMock.mockRejectedValue(new Error('409 conflict'))
    await expect(
      saveModelSettings({
        models: [],
        defaults: {
          'video-script': null,
          'video-analysis': null,
          'product-views': null,
          'clip-generation': null,
          'shot-reference-image': null,
          clipResolution: '720P',
        },
        version: 1,
      }),
    ).rejects.toThrow('409 conflict')
  })

  it('连通性测试使用 POST 与结果 schema', async () => {
    requestMock.mockResolvedValue({ ok: true, latencyMs: 1, message: '连接成功' })
    await testModelConnection(listRequest)
    expect(requestMock).toHaveBeenCalledWith('/model-settings/test', {
      method: 'POST',
      body: listRequest,
      schema: ModelConnectionTestResultSchema,
    })
  })
})
