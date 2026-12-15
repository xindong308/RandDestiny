/**
 * @file Agent 组合适配器测试
 * @description 验证按能力分派：启用自定义模型时脚本与视频分析走 OpenAI 兼容接口、角色设定图仍走原适配器，未启用时全部走原适配器；并验证引擎展示如实反映实际实现。
 */
import { AgentCapability, type AgentCustomModelConfig, type AgentPort } from '../agent/agent.port'
import { CompositeAgentAdapter } from '../agent/adapters/composite.adapter'

const json = (data: unknown): Response => new Response(JSON.stringify(data), { status: 200 })

const completion = (content: string): Response => json({ choices: [{ message: { content } }] })

const scriptInput = {
  idempotencyKey: 'gen-1-script-1',
  prompt: '写一个 3 秒的脚本',
  outputSchema: { type: 'object', required: ['title'] },
  timeoutMs: 5_000,
}

const analysisInput = {
  idempotencyKey: 'analysis-1-run-1',
  prompt: '分析这段视频',
  outputSchema: { type: 'object', required: ['summary'] },
  frames: [],
  timeoutMs: 5_000,
}

const viewsInput = {
  idempotencyKey: 'gen-1-views-1',
  productDescription: '林小满：高二插班生',
  timeoutMs: 5_000,
}

/** 原有的适配器替身：记录是否被调用，返回固定内容 */
const delegateOf = (): jest.Mocked<AgentPort> =>
  ({
    engine: { id: 'mock', label: '本地模拟 Agent' },
    engineOf: jest.fn((_capability: AgentCapability) => ({ id: 'mock', label: '本地模拟 Agent' })),
    draftVideoScript: jest.fn(async () => ({
      draft: { title: '来自原适配器' },
      engine: 'mock',
      durationMs: 0,
    })),
    analyzeVideo: jest.fn(async () => ({
      output: { summary: '来自原适配器' },
      engine: 'mock',
      durationMs: 0,
    })),
    generateProductViews: jest.fn(async () => ({
      image: { bytes: Buffer.from([1]), extension: 'png' as const },
      engine: 'mock',
      durationMs: 0,
    })),
  }) as unknown as jest.Mocked<AgentPort>

const customModel = (overrides: Partial<AgentCustomModelConfig> = {}): AgentCustomModelConfig => ({
  enabled: true,
  baseUrl: 'http://llm.local:8000/v1',
  model: 'qwen3',
  apiKey: 'sk-test',
  ...overrides,
})

const adapterOf = (
  custom: AgentCustomModelConfig,
): { adapter: CompositeAgentAdapter; delegate: jest.Mocked<AgentPort> } => {
  const delegate = delegateOf()
  const adapter = new CompositeAgentAdapter({
    delegate,
    runtime: {
      currentDefaultEngine: () => 'agy',
      currentEngineOf: () => 'agy',
      currentCustomModel: () => custom,
    },
  })
  return { adapter, delegate }
}

describe('CompositeAgentAdapter', () => {
  afterEach(() => jest.restoreAllMocks())

  it('未启用自定义模型时脚本、分析、设定图全部走原适配器', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch')
    const { adapter, delegate } = adapterOf(customModel({ enabled: false }))

    expect(await adapter.draftVideoScript(scriptInput)).toMatchObject({ engine: 'mock' })
    expect(await adapter.analyzeVideo(analysisInput)).toMatchObject({ engine: 'mock' })
    await adapter.generateProductViews(viewsInput)
    expect(delegate.draftVideoScript).toHaveBeenCalledTimes(1)
    expect(delegate.analyzeVideo).toHaveBeenCalledTimes(1)
    expect(delegate.generateProductViews).toHaveBeenCalledTimes(1)
    expect(fetcher).not.toHaveBeenCalled()
    expect(adapter.engine).toEqual({ id: 'mock', label: '本地模拟 Agent' })
    expect(adapter.engineOf(AgentCapability.VIDEO_SCRIPT)).toEqual({
      id: 'mock',
      label: '本地模拟 Agent',
    })
  })

  it('启用自定义模型时脚本与分析走 OpenAI 兼容接口，设定图仍走原适配器', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () =>
        completion('{"title":"自定义模型标题","summary":"自定义分析"}'),
      )
    const { adapter, delegate } = adapterOf(customModel())

    expect(await adapter.draftVideoScript(scriptInput)).toMatchObject({
      draft: { title: '自定义模型标题' },
      engine: 'custom:qwen3',
    })
    expect(await adapter.analyzeVideo(analysisInput)).toMatchObject({
      output: { summary: '自定义分析' },
    })
    await adapter.generateProductViews(viewsInput)

    expect(delegate.draftVideoScript).not.toHaveBeenCalled()
    expect(delegate.analyzeVideo).not.toHaveBeenCalled()
    expect(delegate.generateProductViews).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledTimes(2)

    expect(adapter.engineOf(AgentCapability.VIDEO_SCRIPT)).toEqual({
      id: 'custom',
      label: 'qwen3',
    })
    expect(adapter.engineOf(AgentCapability.PRODUCT_VIEWS)).toEqual({
      id: 'mock',
      label: '本地模拟 Agent',
    })
  })

  it('启用了自定义模型但缺少地址或模型名时仍走原适配器', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch')
    const missingModel = adapterOf(customModel({ model: null }))
    await missingModel.adapter.draftVideoScript(scriptInput)
    expect(missingModel.delegate.draftVideoScript).toHaveBeenCalledTimes(1)

    const missingUrl = adapterOf(customModel({ baseUrl: null }))
    await missingUrl.adapter.analyzeVideo(analysisInput)
    expect(missingUrl.delegate.analyzeVideo).toHaveBeenCalledTimes(1)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('每次都按当前配置分派，切换设置后下一次调用立即生效', async () => {
    const { adapter, delegate } = adapterOf(customModel({ enabled: false }))
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => completion('{"title":"新"}'))
    await adapter.draftVideoScript(scriptInput)
    expect(delegate.draftVideoScript).toHaveBeenCalledTimes(1)

    const runtime = { enabled: false }
    const switching = new CompositeAgentAdapter({
      delegate: delegateOf(),
      runtime: {
        currentDefaultEngine: () => 'agy',
        currentEngineOf: () => 'agy',
        currentCustomModel: () => customModel({ enabled: runtime.enabled }),
      },
    })
    runtime.enabled = true
    expect(await switching.draftVideoScript(scriptInput)).toMatchObject({ engine: 'custom:qwen3' })
  })
})
