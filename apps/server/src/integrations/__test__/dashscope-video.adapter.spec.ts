/**
 * @file DashScope 视频适配器测试
 * @description 用替身 fetch 验证创建任务的 4xx 被转换为提交拒绝错误、5xx 保持可重试、准备阶段按条目的地址模式解析任务地址与查询根地址，以及非 DashScope 视频格式被拒绝；不访问真实接口。
 */
import { ModelApiFormat, ModelEndpointMode, VideoClipResolution } from '@knowframe/shared'
import { IntegrationError } from '../integration.error'
import { DashScopeVideoAdapter } from '../video-gen/adapters/dashscope-video.adapter'
import { VideoGenSubmissionRejectedError } from '../video-gen/video-gen.error'
import type { ModelRuntime, VideoModelConfig } from '../model-runtime.port'

const configOf = (overrides: Partial<VideoModelConfig> = {}): VideoModelConfig => ({
  apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
  endpoint: 'https://dashscope.aliyuncs.com/api/v1',
  endpointMode: ModelEndpointMode.BASE,
  apiKey: 'sk-test',
  id: 'wan-fast',
  label: 'Wan 快速',
  model: 'wan2.6-t2v',
  resolutions: [VideoClipResolution.P720],
  maxDurationSec: 15,
  maxReferenceImages: 5,
  supportsFirstFrame: true,
  supportsAudio: false,
  ...overrides,
})

const runtimeOf = (config: VideoModelConfig): ModelRuntime => ({
  currentAgentModel: () => null,
  productViewModel: async () => {
    throw new Error('本测试不涉及图像模型')
  },
  currentProductViewModel: () => null,
  shotReferenceViewModel: async () => {
    throw new Error('本测试不涉及图像模型')
  },
  currentShotReferenceViewModel: () => null,
  currentClipModel: () => config,
  currentVideoModel: () => config,
})

const input = {
  description: '水杯近景',
  durationSec: 3,
  aspectRatio: '9:16' as const,
  model: 'wan-fast',
}

describe('DashScopeVideoAdapter', () => {
  afterEach(() => jest.restoreAllMocks())

  it('创建任务返回 4xx 时转换为提交拒绝错误', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('模型不存在', { status: 400 }))
    const adapter = new DashScopeVideoAdapter({ runtime: runtimeOf(configOf()) })
    const request = await adapter.prepare(input)

    await expect(adapter.submit(request, 'request-1')).rejects.toBeInstanceOf(
      VideoGenSubmissionRejectedError,
    )
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
    )
  })

  it('把厂商原始 JSON 错误转换为可读文案', async () => {
    const raw = JSON.stringify({
      request_id: 'req-1',
      code: 'Arrearage',
      message: 'Access denied, please make sure your account is in good standing.',
    })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(raw, { status: 400 }))
    const adapter = new DashScopeVideoAdapter({ runtime: runtimeOf(configOf()) })
    const request = await adapter.prepare(input)

    const error = await adapter.submit(request, 'request-1').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(VideoGenSubmissionRejectedError)
    expect((error as Error).message).toContain('账户欠费')
    expect((error as Error).message).not.toContain('request_id')
    expect((error as Error).message).not.toContain('Access denied')
  })

  it('创建任务返回 5xx 时保持可重试错误', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('busy', { status: 503 }))
    const adapter = new DashScopeVideoAdapter({ runtime: runtimeOf(configOf()) })
    const request = await adapter.prepare(input)

    const error = await adapter.submit(request, 'request-1').then(
      () => undefined,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(IntegrationError)
    expect((error as IntegrationError).retryable).toBe(true)
    expect(error).not.toBeInstanceOf(VideoGenSubmissionRejectedError)
  })

  it('完整 URL 模式按原样创建任务，轮询回到厂商根地址', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ output: { task_id: 'task-1', task_status: 'RUNNING' } }), {
          status: 200,
        }),
    )
    const adapter = new DashScopeVideoAdapter({
      runtime: runtimeOf(
        configOf({
          endpoint:
            'https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
          endpointMode: ModelEndpointMode.FULL,
        }),
      ),
    })
    const request = await adapter.prepare(input)
    expect(request.apiRoot).toBe('https://dashscope.aliyuncs.com')
    await adapter.submit(request, 'request-1')
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
    )

    await adapter.getStatus(request, 'task-1')
    expect(fetcher.mock.calls[1]?.[0]).toBe('https://dashscope.aliyuncs.com/api/v1/tasks/task-1')
  })

  it('API 格式不是 DashScope 异步视频时拒绝准备请求', async () => {
    const adapter = new DashScopeVideoAdapter({
      runtime: runtimeOf(configOf({ apiFormat: ModelApiFormat.OPENAI_CHAT })),
    })
    await expect(adapter.prepare(input)).rejects.toThrow('API 格式不是 DashScope 异步视频')
  })
})
