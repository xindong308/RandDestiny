/**
 * @file 模型设置服务测试
 * @description 验证读取时的密钥掩码与末四位、保存时密钥留空沿用原值、clearApiKey 清空、版本不一致返回 409，以及连通性测试的成功、鉴权失败与超时；外部 HTTP 用替身 fetch，不连接数据库。
 */
import { Logger } from '@nestjs/common'
import {
  ErrorCode,
  ModelConnectionTarget,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { AppSettingsEntity } from '../entities/app-settings.entity'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import { ModelSettingsRepository } from '../settings/model-settings.repository'
import { ModelSettingsService } from '../settings/model-settings.service'
import { fakeConfig, InMemoryRepository } from './video-studio.fakes'

const updateInput: UpdateModelSettingsRequest = {
  defaultEngine: 'agy',
  engines: { 'video-script': null, 'video-analysis': null, 'product-views': null },
  customModels: {
    'video-script': { baseUrl: 'http://llm.local:8000/v1', model: 'qwen3' },
    'video-analysis': null,
  },
  clipModels: [{ id: 'happywan', label: 'HappyWan', resolutions: ['720P'] }],
  version: 0,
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
    const runtime = new ModelRuntimeConfig(
      repository,
      fakeConfig({ MASTRA_ENGINE: undefined, COMFYUI_VIDEO_RESOLUTION: '720P' }),
    )
    service = new ModelSettingsService(repository, runtime)
  })

  afterEach(() => jest.restoreAllMocks())

  it('读取设置时密钥只返回是否已配置与末四位，来源标记为数据库', async () => {
    await service.save({ ...updateInput, apiKey: 'sk-live-abcd1234' })
    const view = await service.get()
    expect(view.customModels).toEqual({
      'video-script': { baseUrl: 'http://llm.local:8000/v1', model: 'qwen3' },
      'video-analysis': null,
    })
    expect(view.hasApiKey).toBe(true)
    expect(view.apiKeyMasked).toBe('****1234')
    expect(view.version).toBe(1)
    expect(view.sources['video-script']).toBe('database')
    expect(JSON.stringify(view)).not.toContain('sk-live-abcd1234')
  })

  it('没有保存密钥时读取返回空掩码', async () => {
    await service.save(updateInput)
    expect(await service.get()).toMatchObject({
      hasApiKey: false,
      apiKeyMasked: null,
    })
  })

  it('修改其他字段时密钥留空沿用原值，clearApiKey 才清空', async () => {
    await service.save({ ...updateInput, apiKey: 'sk-keep-9876' })
    const kept = await service.save({
      ...updateInput,
      version: 1,
      customModels: {
        'video-script': { baseUrl: 'http://llm.local:8000/v1', model: 'qwen3-max' },
        'video-analysis': null,
      },
    })
    expect(kept.apiKeyMasked).toBe('****9876')
    expect(rows.rows.values().next().value).toMatchObject({
      payload: { apiKey: 'sk-keep-9876' },
    })

    const cleared = await service.save({ ...updateInput, version: 2, clearApiKey: true })
    expect(cleared).toMatchObject({ hasApiKey: false, apiKeyMasked: null })
  })

  it('版本不一致返回 409 且不写入新设置', async () => {
    await service.save({ ...updateInput, apiKey: 'sk-conflict' })
    await expect(
      service.save({
        ...updateInput,
        version: 0,
        customModels: { 'video-script': null, 'video-analysis': null },
      }),
    ).rejects.toMatchObject({ errorCode: ErrorCode.INVALID_STATE, status: 409 })
    expect((await service.get()).customModels['video-script']).toEqual({
      baseUrl: 'http://llm.local:8000/v1',
      model: 'qwen3',
    })
  })

  it('连通性测试成功返回耗时', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ object: 'list', data: [] }))
    const result = await service.testConnection({
      target: ModelConnectionTarget.CUSTOM_MODEL,
      baseUrl: 'http://llm.local:8000/v1/',
      apiKey: 'sk-test',
      model: 'qwen3',
    })
    expect(result).toMatchObject({ ok: true })
    expect(result.latencyMs).toBeGreaterThanOrEqual(0)
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('http://llm.local:8000/v1/models')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-test')
  })

  it('连通性测试时密钥留空，沿用已保存的密钥', async () => {
    await service.save({ ...updateInput, apiKey: 'sk-saved-4321' })
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ object: 'list', data: [] }))
    const result = await service.testConnection({
      target: ModelConnectionTarget.CUSTOM_MODEL,
      baseUrl: 'http://llm.local:8000/v1',
      model: 'qwen3',
    })
    expect(result).toMatchObject({ ok: true })
    const [, init] = fetcher.mock.calls[0] ?? []
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-saved-4321')
  })

  it('连通性测试鉴权失败与超时都返回可读原因而不是抛错', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => json({}, 401))
    expect(
      await service.testConnection({
        target: ModelConnectionTarget.CUSTOM_MODEL,
        baseUrl: 'http://llm.local:8000/v1',
        model: 'qwen3',
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('API key') })

    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Promise.reject(timeout))
    expect(
      await service.testConnection({
        target: ModelConnectionTarget.COMFYUI,
        baseUrl: 'http://comfy.local:8188',
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('连接超时') })
  })
})
