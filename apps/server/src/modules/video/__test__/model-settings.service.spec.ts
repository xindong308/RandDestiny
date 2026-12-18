/**
 * @file 模型设置服务测试
 * @description 验证逐模型密钥掩码、保存时密钥留空沿用、clearApiKey 清空后缺密钥被拒绝、版本不一致返回 409，以及连通性测试与可用模型列表拉取的成功、沿用已保存密钥与失败兜底；外部 HTTP 用替身 fetch，不连接数据库。
 */
import { Logger } from '@nestjs/common'
import {
  ErrorCode,
  ModelApiFormat,
  ModelEndpointMode,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { AppSettingsEntity } from '../entities/app-settings.entity'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import { ModelSettingsRepository } from '../settings/model-settings.repository'
import { ModelSettingsService } from '../settings/model-settings.service'
import { InMemoryRepository } from './video-studio.fakes'

const updateInput: UpdateModelSettingsRequest = {
  models: [
    {
      id: 'qwen3',
      label: 'Qwen3',
      kind: 'llm',
      model: 'qwen3',
      apiFormat: ModelApiFormat.OPENAI_CHAT,
      endpoint: 'http://llm.local:8000/v1',
      endpointMode: ModelEndpointMode.BASE,
    },
  ],
  defaults: {
    'video-script': 'qwen3',
    'video-analysis': null,
    'product-views': null,
    'clip-generation': null,
    'shot-reference-image': null,
    clipResolution: '720P',
  },
  version: 0,
}

const probeInput = {
  apiFormat: ModelApiFormat.OPENAI_CHAT,
  endpoint: 'http://llm.local:8000/v1',
  endpointMode: ModelEndpointMode.BASE,
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status })

describe('ModelSettingsService', () => {
  let rows: InMemoryRepository<AppSettingsEntity>
  let service: ModelSettingsService

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    rows = new InMemoryRepository<AppSettingsEntity>()
    const repository = new ModelSettingsRepository(rows as never)
    service = new ModelSettingsService(repository, new ModelRuntimeConfig(repository))
  })

  afterEach(() => jest.restoreAllMocks())

  const saveWithKey = (apiKey: string) =>
    service.save({
      ...updateInput,
      models: [{ ...updateInput.models[0]!, apiKey }],
    })

  it('读取设置时每个条目的密钥只返回是否已配置与末四位', async () => {
    await saveWithKey('sk-live-abcd1234')
    const view = await service.get()
    expect(view.models[0]).toMatchObject({
      id: 'qwen3',
      hasApiKey: true,
      apiKeyMasked: '****1234',
    })
    expect(view.version).toBe(1)
    expect(JSON.stringify(view)).not.toContain('sk-live-abcd1234')
  })

  it('条目没有密钥时拒绝保存', async () => {
    await expect(service.save(updateInput)).rejects.toMatchObject({
      errorCode: ErrorCode.VALIDATION_FAILED,
      status: 400,
    })
  })

  it('修改其他字段时密钥留空沿用原值，显式清空后因缺密钥被拒绝', async () => {
    await saveWithKey('sk-keep-9876')
    const kept = await service.save({
      ...updateInput,
      version: 1,
      models: [{ ...updateInput.models[0]!, label: 'Qwen3 Max' }],
    })
    expect(kept.models[0]?.apiKeyMasked).toBe('****9876')

    await expect(
      service.save({
        ...updateInput,
        version: 2,
        models: [{ ...updateInput.models[0]!, clearApiKey: true }],
      }),
    ).rejects.toMatchObject({ errorCode: ErrorCode.VALIDATION_FAILED, status: 400 })
  })

  it('版本不一致返回 409 且不写入新设置', async () => {
    await saveWithKey('sk-conflict')
    await expect(
      service.save({
        ...updateInput,
        version: 0,
        models: [{ ...updateInput.models[0]!, apiKey: 'sk-new' }],
      }),
    ).rejects.toMatchObject({ errorCode: ErrorCode.INVALID_STATE, status: 409 })
    expect((await service.get()).models.map(model => model.id)).toEqual(['qwen3'])
  })

  it('连通性测试成功返回耗时', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ object: 'list', data: [] }))
    const result = await service.testConnection({
      ...probeInput,
      endpoint: 'http://llm.local:8000/v1/',
      apiKey: 'sk-test',
    })
    expect(result).toMatchObject({ ok: true })
    expect(result.latencyMs).toBeGreaterThanOrEqual(0)
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('http://llm.local:8000/v1/models')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-test')
  })

  it('连通性测试时密钥留空，沿用该条目已保存的密钥', async () => {
    await saveWithKey('sk-saved-4321')
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ object: 'list', data: [] }))
    const result = await service.testConnection({ ...probeInput, modelId: 'qwen3' })
    expect(result).toMatchObject({ ok: true })
    const [, init] = fetcher.mock.calls[0] ?? []
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-saved-4321')
  })

  it('请求地址与已保存条目不一致时不复用密钥', async () => {
    await saveWithKey('sk-saved-guard')
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ object: 'list', data: [] }))
    await service.testConnection({
      ...probeInput,
      endpoint: 'https://evil.example.com/v1',
      modelId: 'qwen3',
    })
    const [, init] = fetcher.mock.calls[0] ?? []
    expect(init?.headers).not.toHaveProperty('Authorization')
  })

  it('连通性测试鉴权失败与超时都返回可读原因而不是抛错', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => json({}, 401))
    expect(await service.testConnection(probeInput)).toMatchObject({
      ok: false,
      message: expect.stringContaining('API key'),
    })

    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(timeout))
    expect(
      await service.testConnection({
        apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
        endpoint: 'https://dashscope.aliyuncs.com',
        endpointMode: ModelEndpointMode.BASE,
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('连接超时') })
  })

  it('拉取可用模型列表成功时返回模型 ID', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ data: [{ id: 'qwen3' }, { id: 'qwen-max' }] }))
    const result = await service.availableModels({ ...probeInput, apiKey: 'sk-list' })
    expect(result.models).toEqual(['qwen3', 'qwen-max'])
  })

  it('拉取模型列表失败时返回空列表与原因', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => json({}, 401))
    const result = await service.availableModels({ ...probeInput, apiKey: 'sk-bad' })
    expect(result.models).toEqual([])
    expect(result.message).toContain('API key')
  })

  it('拉取模型列表时密钥留空，沿用该条目已保存的密钥', async () => {
    await saveWithKey('sk-saved-list')
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ data: [{ id: 'qwen3' }] }))
    await service.availableModels({ ...probeInput, modelId: 'qwen3' })
    const [, init] = fetcher.mock.calls[0] ?? []
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-saved-list')
  })
})
