/**
 * @file OpenAI 兼容适配器测试
 * @description 用替身 fetch 验证请求组装（完整 URL 与基址两种地址模式、模型名、JSON 输出要求、参考图片与关键帧的 data URL）、非文本格式被拒绝、回复文本的 JSON 提取、缺少必填字段时抛不可重试错误、超时与 HTTP 错误的可重试判定；不访问真实接口。
 */
import { ModelApiFormat, ModelEndpointMode } from '@knowframe/shared'
import { IntegrationError } from '../integration.error'
import { OpenAiCompatibleAgentAdapter } from '../agent/adapters/openai-compatible.adapter'
import type { AgentModelConfig, ModelRuntime } from '../model-runtime.port'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47])

const completion = (content: string): Response =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })

const configOf = (overrides: Partial<AgentModelConfig> = {}): AgentModelConfig => ({
  apiFormat: ModelApiFormat.OPENAI_CHAT,
  endpoint: 'http://llm.local:8000/v1/',
  endpointMode: ModelEndpointMode.BASE,
  apiKey: 'sk-test',
  id: 'qwen3',
  label: 'Qwen3',
  model: 'qwen3',
  ...overrides,
})

const runtimeOf = (config: AgentModelConfig | null): ModelRuntime => ({
  currentAgentModel: () => config,
  productViewModel: async () => {
    throw new Error('本测试不涉及图像模型')
  },
  currentProductViewModel: () => null,
  shotReferenceViewModel: async () => {
    throw new Error('本测试不涉及图像模型')
  },
  currentShotReferenceViewModel: () => null,
  currentClipModel: () => null,
  currentVideoModel: () => null,
})

const adapterOf = (config = configOf()): OpenAiCompatibleAgentAdapter =>
  new OpenAiCompatibleAgentAdapter({ runtime: runtimeOf(config) })

const scriptInput = {
  idempotencyKey: 'gen-1-script-1',
  prompt: '写一个 3 秒的脚本',
  outputSchema: { type: 'object', required: ['title', 'script'] },
  timeoutMs: 5_000,
}

async function captureError(promise: Promise<unknown>): Promise<IntegrationError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  )
  if (!(error instanceof IntegrationError))
    throw new Error(`期望 IntegrationError：${String(error)}`)
  return error
}

describe('OpenAiCompatibleAgentAdapter', () => {
  afterEach(() => jest.restoreAllMocks())

  it('脚本生成按 JSON 输出并带上参考图片的 data URL', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => completion('```json\n{"title":"标题","script":"脚本"}\n```'))
    const result = await adapterOf().draftVideoScript({
      ...scriptInput,
      image: { bytes: PNG, extension: 'png' },
    })

    expect(result.draft).toEqual({ title: '标题', script: '脚本' })
    expect(result.engine).toBe('cloud:qwen3')
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('http://llm.local:8000/v1/chat/completions')
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(body).toMatchObject({ model: 'qwen3', response_format: { type: 'json_object' } })
    expect(JSON.stringify(body)).toContain(`data:image/png;base64,${PNG.toString('base64')}`)
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-test')
  })

  it('完整 URL 模式按原样请求，不再拼接路径', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => completion('{"title":"标题","script":"脚本"}'))

    await adapterOf(
      configOf({
        endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
        endpointMode: ModelEndpointMode.FULL,
      }),
    ).draftVideoScript(scriptInput)

    expect(fetcher.mock.calls[0]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    )
  })

  it('自定义兼容厂商的基址拼接 /chat/completions', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => completion('{"title":"标题","script":"脚本"}'))

    await adapterOf(configOf({ endpoint: 'https://llm.example.com/openai/v1' })).draftVideoScript(
      scriptInput,
    )

    expect(fetcher.mock.calls[0]?.[0]).toBe('https://llm.example.com/openai/v1/chat/completions')
  })

  it('API 格式不是文本时抛不可重试错误，不发请求', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch')
    const error = await captureError(
      adapterOf(configOf({ apiFormat: ModelApiFormat.OPENAI_IMAGES })).draftVideoScript(
        scriptInput,
      ),
    )
    expect(error.retryable).toBe(false)
    expect(error.message).toContain('不是 OpenAI Chat Completions')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('视频分析把关键帧按顺序作为图片传入，并从带说明的回复中提取 JSON', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => completion('结果如下 {"summary":"分析结论"} 以上'))
    const result = await adapterOf().analyzeVideo({
      idempotencyKey: 'analysis-1-run-1',
      prompt: '分析视频',
      outputSchema: { type: 'object', required: ['summary'] },
      frames: [
        { bytes: PNG, extension: 'png' },
        { bytes: PNG, extension: 'jpg' },
      ],
      timeoutMs: 5_000,
    })
    expect(result.output).toEqual({ summary: '分析结论' })
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)) as {
      messages: { content: { type: string; image_url?: { url: string } }[] }[]
    }
    const images = (body.messages[1]?.content ?? []).filter(part => part.type === 'image_url')
    expect(images).toHaveLength(2)
    expect(images[1]?.image_url?.url).toContain('data:image/jpeg;base64,')
  })

  it('缺少必填字段时抛不可重试错误', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => completion('{"title":"只有标题"}'))
    const error = await captureError(adapterOf().draftVideoScript(scriptInput))
    expect(error.retryable).toBe(false)
    expect(error.message).toContain('缺少字段：script')
  })

  it('回复不是 JSON 对象时抛不可重试错误', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => completion('好的，我已生成脚本。'))
    const error = await captureError(adapterOf().draftVideoScript(scriptInput))
    expect(error.retryable).toBe(false)
    expect(error.message).toContain('不是 JSON')
  })

  it('请求超时抛可重试错误并给出超时时间', async () => {
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(timeout))
    const error = await captureError(adapterOf().draftVideoScript(scriptInput))
    expect(error.retryable).toBe(true)
    expect(error.message).toContain('请求超时（5000ms）')
  })

  it('HTTP 错误按状态判定是否可重试', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('bad key', { status: 401 }))
    const authError = await captureError(adapterOf().draftVideoScript(scriptInput))
    expect(authError.retryable).toBe(false)
    expect(authError.message).toContain('HTTP 401')

    fetcher.mockImplementation(async () => new Response('busy', { status: 503 }))
    const serverError = await captureError(adapterOf().draftVideoScript(scriptInput))
    expect(serverError.retryable).toBe(true)
  })

  it('未配置模型时直接报不可重试错误，不发请求', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch')
    const adapter = new OpenAiCompatibleAgentAdapter({ runtime: runtimeOf(null) })
    const error = await captureError(adapter.draftVideoScript(scriptInput))
    expect(error.retryable).toBe(false)
    expect(error.message).toContain('尚未配置')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('引擎信息使用模型名，未配置时退化为固定文案', () => {
    expect(adapterOf().engine).toEqual({ id: 'cloud', label: 'qwen3' })
    const empty = new OpenAiCompatibleAgentAdapter({ runtime: runtimeOf(null) })
    expect(empty.engine).toEqual({ id: 'cloud', label: '云端文本模型' })
  })
})
