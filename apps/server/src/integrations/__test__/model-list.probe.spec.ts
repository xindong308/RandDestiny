/**
 * @file 可用模型列表探测测试
 * @description 用替身 fetch 验证模型列表地址、结果去重、厂商返回非列表结构、鉴权失败、超时与网络错误的可读原因；不访问真实接口。
 */
import { ModelApiFormat, ModelEndpointMode } from '@knowframe/shared'
import { listAvailableModels } from '../model-list.probe'

const request = (
  overrides: Partial<Parameters<typeof listAvailableModels>[0]> = {},
): Parameters<typeof listAvailableModels>[0] => ({
  apiFormat: ModelApiFormat.OPENAI_CHAT,
  endpoint: 'https://api.openai.com/v1',
  endpointMode: ModelEndpointMode.BASE,
  apiKey: 'sk-list',
  ...overrides,
})

describe('listAvailableModels', () => {
  afterEach(() => jest.restoreAllMocks())

  it('返回厂商模型 ID 并去重', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            data: [{ id: 'gpt-4o-mini' }, { id: 'qwen-max' }, { id: 'gpt-4o-mini' }],
          }),
          { status: 200 },
        ),
    )
    const result = await listAvailableModels(request())
    expect(result.models).toEqual(['gpt-4o-mini', 'qwen-max'])
    expect(result.message).toContain('2 个模型')
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('https://api.openai.com/v1/models')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-list')
  })

  it('DashScope 图像格式走兼容模式的模型列表', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }))
    await listAvailableModels(
      request({
        apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
        endpoint: 'https://dashscope.aliyuncs.com',
      }),
    )
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1/models')
  })

  it('鉴权失败返回空列表与原因', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{}', { status: 401 }))
    const result = await listAvailableModels(request())
    expect(result.models).toEqual([])
    expect(result.message).toContain('API key')
  })

  it('接口不存在时提示手动填写', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{}', { status: 404 }))
    const result = await listAvailableModels(request())
    expect(result.models).toEqual([])
    expect(result.message).toContain('手动填写')
  })

  it('返回结构不是模型列表时给出可读原因', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(JSON.stringify({ models: ['x'] }), { status: 200 }))
    const result = await listAvailableModels(request())
    expect(result.models).toEqual([])
    expect(result.message).toContain('不是模型列表')
  })

  it('超时与网络错误不抛错', async () => {
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(timeout))
    expect(await listAvailableModels(request())).toMatchObject({
      models: [],
      message: expect.stringContaining('超时'),
    })

    const refused = Object.assign(new Error('fetch failed'), {
      cause: { code: 'ECONNREFUSED', address: '127.0.0.1', port: 8000 },
    })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(refused))
    expect(await listAvailableModels(request())).toMatchObject({
      models: [],
      message: expect.stringContaining('连接被拒绝'),
    })
  })
})
