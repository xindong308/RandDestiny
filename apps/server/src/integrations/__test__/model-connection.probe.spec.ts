/**
 * @file 模型连接探测测试
 * @description 用替身 fetch 验证不同 API 格式与地址模式下的探测地址（OpenAI 系 /models、DashScope 视频任务接口）、鉴权头、成功耗时、鉴权失败与地址错误的可读原因，以及超时返回失败而不抛错。
 */
import { MODEL_CONNECTION_TEST_TIMEOUT_MS, ModelApiFormat, ModelEndpointMode } from '@knowframe/shared'
import { probeModelConnection } from '../model-connection.probe'

const response = (status: number): Response => new Response('{}', { status })

const probeInput = (
  overrides: Partial<Parameters<typeof probeModelConnection>[0]> = {},
): Parameters<typeof probeModelConnection>[0] => ({
  apiFormat: ModelApiFormat.OPENAI_CHAT,
  endpoint: 'http://llm.local:8000/v1',
  endpointMode: ModelEndpointMode.BASE,
  ...overrides,
})

describe('probeModelConnection', () => {
  afterEach(() => jest.restoreAllMocks())

  it('OpenAI 文本格式探 /models 并带上 Bearer 密钥', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(200))
    const result = await probeModelConnection(probeInput({ apiKey: 'sk-probe' }))
    expect(result).toMatchObject({ ok: true })
    expect(result.message).toContain('连接成功')
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('http://llm.local:8000/v1/models')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-probe')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it('完整 URL 模式也能反推出模型列表地址', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(200))
    await probeModelConnection(
      probeInput({
        endpoint: 'https://api.deepseek.com/v1/chat/completions',
        endpointMode: ModelEndpointMode.FULL,
      }),
    )
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.deepseek.com/v1/models')
  })

  it('DashScope 视频格式探任务查询接口，未带密钥时不发送鉴权头', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(404))
    const result = await probeModelConnection(
      probeInput({
        apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
        endpoint: 'https://dashscope.aliyuncs.com/api/v1',
      }),
    )
    expect(result).toMatchObject({ ok: true })
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe(
      'https://dashscope.aliyuncs.com/api/v1/tasks/00000000-0000-0000-0000-000000000000',
    )
    expect(init?.headers).not.toHaveProperty('Authorization')
  })

  it('DashScope 图像格式探兼容模式的模型列表', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(200))
    await probeModelConnection(
      probeInput({
        apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
        endpoint: 'https://dashscope.aliyuncs.com',
      }),
    )
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/compatible-mode/v1/models',
    )
  })

  it('鉴权失败与地址错误返回可读原因，不抛错', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(401))
    expect(await probeModelConnection(probeInput())).toMatchObject({
      ok: false,
      message: expect.stringContaining('API key'),
    })

    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(404))
    expect(await probeModelConnection(probeInput())).toMatchObject({
      ok: false,
      message: expect.stringContaining('接口不存在'),
    })
  })

  it('自定义本机接口地址仍允许探测，不受图片结果下载限制影响', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(200))
    const result = await probeModelConnection(probeInput({ endpoint: 'http://127.0.0.1:8000/v1' }))
    expect(result).toMatchObject({ ok: true })
    expect(fetcher.mock.calls[0]?.[0]).toBe('http://127.0.0.1:8000/v1/models')
  })

  it('超时返回失败并说明超时时间', async () => {
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(timeout))
    const result = await probeModelConnection(probeInput())
    expect(result.ok).toBe(false)
    expect(result.message).toContain(String(MODEL_CONNECTION_TEST_TIMEOUT_MS))
  })

  it('网络错误给出可读原因', async () => {
    const refused = Object.assign(new Error('fetch failed'), {
      cause: { code: 'ECONNREFUSED', address: '127.0.0.1', port: 8000 },
    })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(refused))
    expect(await probeModelConnection(probeInput({ endpoint: 'http://127.0.0.1:8000/v1' }))).toMatchObject(
      { ok: false, message: expect.stringContaining('连接被拒绝') },
    )
  })
})
