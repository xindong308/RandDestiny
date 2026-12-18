/**
 * @file 云端图像适配器测试
 * @description 用替身 fetch 验证上一版设定图同样要求参考图能力、厂商返回的图片地址只允许公网 http/https、合法地址可以正常下载、按提交时定格的模型执行、提交时的模型已被删除时给出可读错误，以及按 API 格式选择 OpenAI 或 DashScope 原生协议并兼容「同步图片」与「task_id 轮询」两种响应形态；不访问真实接口。
 */
import { ModelApiFormat, ModelEndpointMode } from '@knowframe/shared'
import { CloudImageGenAdapter } from '../image-gen/adapters/cloud-image.adapter'
import type { ImageModelConfig, ModelRuntime } from '../model-runtime.port'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3T7wAAAABJRU5ErkJggg==',
  'base64',
)

const configOf = (overrides: Partial<ImageModelConfig> = {}): ImageModelConfig => ({
  apiFormat: ModelApiFormat.OPENAI_IMAGES,
  endpoint: 'https://api.openai.com/v1',
  endpointMode: ModelEndpointMode.BASE,
  apiKey: 'sk-test',
  id: 'gpt-image-1',
  label: 'GPT Image',
  model: 'gpt-image-1',
  editModel: null,
  supportsReferenceImages: true,
  supportsEdit: true,
  ...overrides,
})

/** defaultConfig 是当前默认图像模型；extra 可通过 modelId 取到（模拟提交时定格后又被切换默认值） */
const runtimeOf = (
  defaultConfig: ImageModelConfig,
  extra: ImageModelConfig[] = [],
): ModelRuntime => {
  const byId = new Map([defaultConfig, ...extra].map(config => [config.id, config]))
  return {
    currentAgentModel: () => null,
    productViewModel: async modelId => {
      const found = modelId ? byId.get(modelId) : defaultConfig
      if (!found) throw new Error('提交时的图像模型已被删除，请重新选择模型')
      return found
    },
    currentProductViewModel: () => defaultConfig,
    shotReferenceViewModel: async modelId => {
      const found = modelId ? byId.get(modelId) : defaultConfig
      if (!found) throw new Error('提交时的图像模型已被删除，请重新选择模型')
      return found
    },
    currentShotReferenceViewModel: () => defaultConfig,
    currentClipModel: () => null,
    currentVideoModel: () => null,
  }
}

const generationResponse = (url: string): Response =>
  new Response(JSON.stringify({ data: [{ url }] }), { status: 200 })

const input = {
  idempotencyKey: 'views-1',
  productDescription: '银发少年，深蓝校服',
  timeoutMs: 5_000,
}

describe('CloudImageGenAdapter', () => {
  afterEach(() => jest.restoreAllMocks())

  it('只有上一版设定图时也要求模型声明参考图能力', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch')
    const adapter = new CloudImageGenAdapter({
      runtime: runtimeOf(configOf({ supportsReferenceImages: false })),
    })

    await expect(
      adapter.generateCharacterSheet({
        ...input,
        previousSheet: { bytes: PNG, extension: 'png' },
      }),
    ).rejects.toThrow('未声明支持参考图')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('拒绝 localhost、私有网段与链路本地地址的图片结果', async () => {
    const adapter = new CloudImageGenAdapter({ runtime: runtimeOf(configOf()) })
    for (const url of [
      'http://127.0.0.1/image.png',
      'http://localhost/image.png',
      'http://10.0.0.8/image.png',
      'http://169.254.169.254/latest/meta-data',
    ]) {
      const fetcher = jest
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async () => generationResponse(url))
      await expect(adapter.generateCharacterSheet(input)).rejects.toThrow('不在允许的公网范围内')
      expect(fetcher).toHaveBeenCalledTimes(1)
      fetcher.mockRestore()
    }
  })

  it('把厂商原始 JSON 错误转换为可读文案', async () => {
    const raw = JSON.stringify({
      request_id: 'req-1',
      code: 'Arrearage',
      message: 'Access denied, please make sure your account is in good standing.',
    })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(raw, { status: 400 }))
    const adapter = new CloudImageGenAdapter({ runtime: runtimeOf(configOf()) })

    const error = await adapter.generateCharacterSheet(input).catch((e: unknown) => e)
    expect((error as Error).message).toContain('账户欠费')
    expect((error as Error).message).not.toContain('request_id')
    expect((error as Error).message).not.toContain('Access denied')
  })

  it('拒绝非 http/https 的图片结果', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => generationResponse('file:///etc/passwd'))
    const adapter = new CloudImageGenAdapter({ runtime: runtimeOf(configOf()) })

    await expect(adapter.generateCharacterSheet(input)).rejects.toThrow('不在允许的公网范围内')
  })

  it('合法公网地址正常下载并校验图片签名', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async request => {
      const url = String(request)
      return url.includes('/images/generations')
        ? generationResponse('https://images.example.com/result.png')
        : new Response(PNG, { status: 200 })
    })
    const adapter = new CloudImageGenAdapter({ runtime: runtimeOf(configOf()) })

    const result = await adapter.generateCharacterSheet(input)
    expect(result.image.extension).toBe('png')
    expect(result.image.bytes).toEqual(PNG)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.openai.com/v1/images/generations')
  })

  it('DashScope 原生格式走 multimodal-generation 地址并轮询任务', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async request => {
      const url = String(request)
      if (url.includes('/multimodal-generation/generation'))
        return new Response(
          JSON.stringify({
            output: {
              choices: [
                {
                  message: {
                    content: [{ type: 'image', image: 'https://images.example.com/sheet.png' }],
                  },
                },
              ],
            },
          }),
          { status: 200 },
        )
      return new Response(PNG, { status: 200 })
    })
    const adapter = new CloudImageGenAdapter({
      runtime: runtimeOf(
        configOf({
          apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
          endpoint: 'https://dashscope.aliyuncs.com',
          endpointMode: ModelEndpointMode.BASE,
          id: 'wan-image',
          label: '万相图像',
          model: 'wan2.6-image',
        }),
      ),
    })

    const result = await adapter.generateCharacterSheet({
      ...input,
      previousSheet: { bytes: PNG, extension: 'png' },
    })
    expect(result.engine).toBe('万相图像:wan2.6-image')
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    )
  })

  it('DashScope 图像没有参考图时走文生图端点并带异步头', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async request => {
      const url = String(request)
      if (url.includes('/text2image/image-synthesis'))
        return new Response(JSON.stringify({ output: { task_id: 'task-1' } }), { status: 200 })
      if (url.includes('/tasks/task-1'))
        return new Response(
          JSON.stringify({
            output: {
              task_status: 'SUCCEEDED',
              results: [{ url: 'https://images.example.com/sheet.png' }],
            },
          }),
          { status: 200 },
        )
      return new Response(PNG, { status: 200 })
    })
    const adapter = new CloudImageGenAdapter({
      runtime: runtimeOf(
        configOf({
          apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
          endpoint: 'https://dashscope.aliyuncs.com',
          endpointMode: ModelEndpointMode.BASE,
          id: 'wan-image',
          label: '万相图像',
          model: 'wan2.6-image',
        }),
      ),
      pollIntervalMs: 0,
    })

    const result = await adapter.generateCharacterSheet(input)
    expect(result.image.bytes).toEqual(PNG)
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis',
    )
    expect((init?.headers as Record<string, string>)['X-DashScope-Async']).toBe('enable')
  })

  it('API 格式不是图像接口时抛可读错误', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch')
    const adapter = new CloudImageGenAdapter({
      runtime: runtimeOf(configOf({ apiFormat: ModelApiFormat.DASHSCOPE_VIDEO })),
    })

    await expect(adapter.generateCharacterSheet(input)).rejects.toThrow('不是图像接口')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('按提交时定格的模型执行，执行期间切换默认模型不影响本轮', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async request => {
      const url = String(request)
      return url.includes('/images/generations')
        ? generationResponse('https://images.example.com/result.png')
        : new Response(PNG, { status: 200 })
    })
    const adapter = new CloudImageGenAdapter({
      runtime: runtimeOf(
        configOf({
          id: 'image-b',
          label: '图像 B',
          model: 'model-b',
          endpoint: 'https://b.example.com/v1',
        }),
        [
          configOf({
            id: 'image-a',
            label: '图像 A',
            model: 'model-a',
            endpoint: 'https://a.example.com/v1',
          }),
        ],
      ),
    })

    const result = await adapter.generateCharacterSheet({ ...input, modelId: 'image-a' })
    expect(result.engine).toBe('图像 A:model-a')
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://a.example.com/v1/images/generations')
  })

  it('提交时的图像模型已被删除时给出可读错误', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch')
    const adapter = new CloudImageGenAdapter({ runtime: runtimeOf(configOf()) })

    await expect(adapter.generateCharacterSheet({ ...input, modelId: 'gone' })).rejects.toThrow(
      '已被删除',
    )
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('DashScope 多模态响应只有 task_id 时轮询任务取图', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(async request => {
      const url = String(request)
      if (url.includes('/multimodal-generation/generation'))
        return new Response(
          JSON.stringify({ output: { task_id: 'task-9', task_status: 'PENDING' } }),
          { status: 200 },
        )
      if (url.includes('/tasks/task-9'))
        return new Response(
          JSON.stringify({
            output: {
              task_status: 'SUCCEEDED',
              results: [{ url: 'https://images.example.com/sheet.png' }],
            },
          }),
          { status: 200 },
        )
      return new Response(PNG, { status: 200 })
    })
    const adapter = new CloudImageGenAdapter({
      runtime: runtimeOf(
        configOf({
          apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
          endpoint: 'https://dashscope.aliyuncs.com',
          id: 'wan-image',
          label: '万相图像',
          model: 'wan2.6-image',
        }),
      ),
      pollIntervalMs: 0,
    })

    const result = await adapter.generateCharacterSheet({
      ...input,
      previousSheet: { bytes: PNG, extension: 'png' },
    })
    expect(result.image.bytes).toEqual(PNG)
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/tasks/task-9'))).toBe(true)
  })

  it('DashScope 响应既没有图片也没有 task_id 时给出可读错误', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(
        async () =>
          new Response(JSON.stringify({ output: {}, request_id: 'req-2' }), { status: 200 }),
      )
    const adapter = new CloudImageGenAdapter({
      runtime: runtimeOf(
        configOf({
          apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
          endpoint: 'https://dashscope.aliyuncs.com',
          id: 'wan-image',
          label: '万相图像',
          model: 'wan2.6-image',
        }),
      ),
    })

    await expect(
      adapter.generateCharacterSheet({
        ...input,
        previousSheet: { bytes: PNG, extension: 'png' },
      }),
    ).rejects.toThrow('没有图片地址或任务 id')
  })
})
