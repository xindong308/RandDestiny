/**
 * @file 模型连接探测测试
 * @description 用替身 fetch 验证三类目标的探测地址与鉴权头、成功耗时、鉴权失败与地址错误的可读原因，以及超时返回失败而不抛错。
 */
import { MODEL_CONNECTION_TEST_TIMEOUT_MS, ModelConnectionTarget } from '@knowframe/shared'
import { probeModelConnection } from '../model-connection.probe'

const response = (status: number): Response => new Response('{}', { status })

describe('probeModelConnection', () => {
  afterEach(() => jest.restoreAllMocks())

  it('自定义模型探 /models 并带上 Bearer 密钥', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(200))
    const result = await probeModelConnection({
      target: ModelConnectionTarget.CUSTOM_MODEL,
      baseUrl: 'http://llm.local:8000/v1/',
      apiKey: 'sk-probe',
      model: 'qwen3',
    })
    expect(result).toMatchObject({ ok: true })
    expect(result.message).toContain('连接成功')
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('http://llm.local:8000/v1/models')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-probe')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it('Mastra 探 /health，未带密钥时不发送鉴权头', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(200))
    await probeModelConnection({
      target: ModelConnectionTarget.MASTRA,
      baseUrl: 'http://mastra.local:4111',
    })
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('http://mastra.local:4111/health')
    expect(init?.headers).not.toHaveProperty('Authorization')
  })

  it('鉴权失败与地址错误返回可读原因，不抛错', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(401))
    expect(
      await probeModelConnection({
        target: ModelConnectionTarget.CUSTOM_MODEL,
        baseUrl: 'http://llm.local:8000/v1',
        model: 'qwen3',
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('API key') })

    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(404))
    expect(
      await probeModelConnection({
        target: ModelConnectionTarget.COMFYUI,
        baseUrl: 'http://comfy.local:8188',
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('ComfyUI') })
  })

  it('超时返回失败并说明超时时间', async () => {
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(timeout))
    const result = await probeModelConnection({
      target: ModelConnectionTarget.MASTRA,
      baseUrl: 'http://mastra.local:4111',
    })
    expect(result.ok).toBe(false)
    expect(result.message).toContain(String(MODEL_CONNECTION_TEST_TIMEOUT_MS))
  })

  it('网络错误给出可读原因', async () => {
    const refused = Object.assign(new Error('fetch failed'), {
      cause: { code: 'ECONNREFUSED', address: '127.0.0.1', port: 8188 },
    })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(refused))
    expect(
      await probeModelConnection({
        target: ModelConnectionTarget.COMFYUI,
        baseUrl: 'http://127.0.0.1:8188',
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('连接被拒绝') })
  })
})
