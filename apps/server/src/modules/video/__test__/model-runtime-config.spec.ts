/**
 * @file 模型运行时配置测试
 * @description 验证「数据库 → 环境变量 → 内置默认」三种来源、1 秒内复用缓存、invalidate() 后立即重新读取，以及运行摘要与镜头目录默认值。
 */
import { ModelSettingSource, VideoClipResolution, ModelSettingCapability } from '@knowframe/shared'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import type { ModelSettingsRecord } from '../settings/model-settings.repository'
import { defaultModelSettings } from '../settings/model-settings.repository'

const recordOf = (overrides: Partial<ModelSettingsRecord> = {}): ModelSettingsRecord => ({
  settings: defaultModelSettings(),
  apiKey: null,
  version: 0,
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
})

/** 用户保存过的设置：全局默认 codex，脚本用 agy，其余跟随全局默认 */
const savedRecord = (): ModelSettingsRecord =>
  recordOf({
    version: 2,
    apiKey: 'sk-secret-9999',
    settings: {
      defaultEngine: 'codex',
      engines: {
        [ModelSettingCapability.VIDEO_SCRIPT]: 'agy',
        [ModelSettingCapability.VIDEO_ANALYSIS]: null,
        [ModelSettingCapability.PRODUCT_VIEWS]: null,
      },
      customModels: {
        [ModelSettingCapability.VIDEO_SCRIPT]: {
          baseUrl: 'http://llm.local/v1',
          model: 'qwen3',
        },
        [ModelSettingCapability.VIDEO_ANALYSIS]: null,
      },
      clipModels: [
        { id: 'happywan', label: 'HappyWan', resolutions: [VideoClipResolution.P720] },
        { id: 'wan-fast', label: '万相快速版', resolutions: [VideoClipResolution.P720] },
      ],
    },
  })

/** 只返回显式给出的键，未配置的环境变量一律为 undefined（便于覆盖「来源为默认值」） */
const configOf = (env: Record<string, unknown> = {}): never =>
  ({ get: (key: string) => env[key] }) as never

const runtimeOf = (
  record: ModelSettingsRecord,
  env: Record<string, unknown> = {},
): { runtime: ModelRuntimeConfig; load: jest.Mock } => {
  const load = jest.fn(async () => record)
  const runtime = new ModelRuntimeConfig({ load } as never, configOf(env))
  return { runtime, load }
}

describe('ModelRuntimeConfig', () => {
  it('用户保存过设置时以数据库为准，来源标记为 database', async () => {
    const { runtime } = runtimeOf(savedRecord(), { MASTRA_ENGINE: 'agy' })
    expect(await runtime.defaultEngine()).toEqual({
      value: 'codex',
      source: ModelSettingSource.DATABASE,
    })
    expect(await runtime.engineOf(ModelSettingCapability.VIDEO_SCRIPT)).toEqual({
      value: 'agy',
      source: ModelSettingSource.DATABASE,
    })
    // 选了「跟随全局默认」时取全局默认值，来源仍是数据库
    expect(await runtime.engineOf(ModelSettingCapability.PRODUCT_VIEWS)).toEqual({
      value: 'codex',
      source: ModelSettingSource.DATABASE,
    })
  })

  it('数据库没有保存过设置时逐项回退环境变量，再回退内置默认', async () => {
    const { runtime } = runtimeOf(recordOf(), {
      MASTRA_VIDEO_SCRIPT_ENGINE: 'codex',
      MASTRA_ENGINE: undefined,
    })
    expect(await runtime.engineOf(ModelSettingCapability.VIDEO_SCRIPT)).toEqual({
      value: 'codex',
      source: ModelSettingSource.ENV,
    })
    expect(await runtime.defaultEngine()).toEqual({
      value: 'agy',
      source: ModelSettingSource.DEFAULT,
    })
    expect(await runtime.engineOf(ModelSettingCapability.VIDEO_ANALYSIS)).toEqual({
      value: 'agy',
      source: ModelSettingSource.DEFAULT,
    })
    expect(await runtime.customModel(ModelSettingCapability.VIDEO_SCRIPT)).toEqual({
      enabled: false,
      baseUrl: null,
      model: null,
      apiKey: null,
    })
  })

  it('镜头画质按环境变量回退，镜头目录与默认模型来自数据库', async () => {
    const { runtime } = runtimeOf(savedRecord(), { COMFYUI_VIDEO_RESOLUTION: '1080P' })
    expect(await runtime.defaultClipResolution()).toEqual({
      value: VideoClipResolution.P1080,
      source: ModelSettingSource.ENV,
    })
    expect(await runtime.defaultClipModel()).toEqual({
      value: 'happywan',
      source: ModelSettingSource.DATABASE,
    })
    expect((await runtime.clipModels()).value.map(model => model.id)).toEqual([
      'happywan',
      'wan-fast',
    ])

    const defaults = runtimeOf(recordOf()).runtime
    expect(await defaults.defaultClipResolution()).toEqual({
      value: VideoClipResolution.P720,
      source: ModelSettingSource.DEFAULT,
    })
    expect(await defaults.defaultClipModel()).toEqual({
      value: 'happywan',
      source: ModelSettingSource.DEFAULT,
    })
  })

  it('1 秒内复用缓存，invalidate() 后立即重新读取', async () => {
    const first = savedRecord()
    const load = jest.fn(async () => first)
    const runtime = new ModelRuntimeConfig({ load } as never, configOf())

    expect((await runtime.defaultEngine()).value).toBe('codex')
    expect((await runtime.defaultEngine()).value).toBe('codex')
    expect(load).toHaveBeenCalledTimes(1)
    // 同步读取复用同一份缓存
    expect(runtime.currentDefaultEngine()).toBe('codex')

    const next = recordOf({ version: 3, settings: { ...first.settings, defaultEngine: 'agy' } })
    load.mockImplementation(async () => next)
    runtime.invalidate()
    expect((await runtime.defaultEngine()).value).toBe('agy')
    expect(runtime.currentDefaultEngine()).toBe('agy')
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('摘要给出各环节生效引擎、来源、可选引擎与自定义模型状态', async () => {
    const summary = await runtimeOf(savedRecord()).runtime.summary()
    expect(summary).toMatchObject({
      defaultEngine: 'codex',
      effectiveEngines: {
        'video-script': 'agy',
        'video-analysis': 'codex',
        'product-views': 'codex',
      },
      sources: {
        defaultEngine: ModelSettingSource.DATABASE,
        'video-script': ModelSettingSource.DATABASE,
        'video-analysis': ModelSettingSource.DATABASE,
        'product-views': ModelSettingSource.DATABASE,
        clipModels: ModelSettingSource.DATABASE,
      },
      customModel: { enabled: true, model: 'qwen3', hasApiKey: true },
      defaultClipModel: 'happywan',
      defaultClipResolution: VideoClipResolution.P720,
    })
    expect(summary.engineOptions.map(option => option.id)).toEqual(['agy', 'codex'])
    expect(await runtimeOf(savedRecord()).runtime.sources()).toEqual(summary.sources)
  })

  it('目录中没有内置默认模型时取目录第一条', async () => {
    const record = savedRecord()
    record.settings.clipModels = [
      { id: 'wan-fast', label: '万相快速版', resolutions: [VideoClipResolution.P720] },
    ]
    expect((await runtimeOf(record).runtime.defaultClipModel()).value).toBe('wan-fast')
  })

  it('查库失败时按默认值继续提供服务', async () => {
    const runtime = new ModelRuntimeConfig(
      { load: jest.fn(async () => Promise.reject(new Error('db down'))) } as never,
      configOf(),
    )
    expect(await runtime.defaultEngine()).toEqual({
      value: 'agy',
      source: ModelSettingSource.DEFAULT,
    })
  })
})
