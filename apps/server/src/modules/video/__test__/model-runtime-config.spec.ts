/**
 * @file 模型运行时配置测试
 * @description 验证按环节解析模型条目与其端点信息、条目缺密钥时抛 MODEL_NOT_CONFIGURED、按模型标识取视频与图像模型、1 秒缓存与 invalidate() 的代次校验（读取在途时保存不写回旧结果），以及运行摘要的 configured 标记。
 */
import {
  ErrorCode,
  ModelApiFormat,
  ModelEndpointMode,
  ModelSettingCapability,
} from '@knowframe/shared'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import type { ModelSettingsRecord } from '../settings/model-settings.repository'
import { defaultModelSettings } from '../settings/model-settings.repository'

const recordOf = (overrides: Partial<ModelSettingsRecord> = {}): ModelSettingsRecord => ({
  settings: {
    ...defaultModelSettings(),
    models: [
      {
        id: 'gpt-4o-mini',
        label: 'GPT-4o mini',
        kind: 'llm',
        model: 'gpt-4o-mini',
        apiFormat: ModelApiFormat.OPENAI_CHAT,
        endpoint: 'https://api.openai.com/v1',
        endpointMode: ModelEndpointMode.BASE,
      },
      {
        id: 'gpt-image-1',
        label: 'GPT Image',
        kind: 'image',
        model: 'gpt-image-1',
        apiFormat: ModelApiFormat.OPENAI_IMAGES,
        endpoint: 'https://api.openai.com/v1',
        endpointMode: ModelEndpointMode.BASE,
        supportsReferenceImages: true,
        supportsEdit: true,
        editModel: null,
      },
      {
        id: 'wan-r2v',
        label: '万相参考生视频',
        kind: 'video',
        model: 'wan2.7-r2v',
        apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
        endpoint: 'https://dashscope.aliyuncs.com',
        endpointMode: ModelEndpointMode.BASE,
        resolutions: ['720P', '1080P'],
        maxDurationSec: 15,
        maxReferenceImages: 5,
        supportsFirstFrame: true,
        supportsAudio: false,
      },
    ],
    defaults: {
      ...defaultModelSettings().defaults,
      [ModelSettingCapability.VIDEO_SCRIPT]: 'gpt-4o-mini',
      [ModelSettingCapability.PRODUCT_VIEWS]: 'gpt-image-1',
      [ModelSettingCapability.CLIP_GENERATION]: 'wan-r2v',
      [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: 'gpt-image-1',
    },
  },
  modelKeys: { 'gpt-4o-mini': 'sk-test', 'gpt-image-1': 'sk-image', 'wan-r2v': 'sk-video' },
  version: 1,
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
})

const runtimeOf = (
  record: ModelSettingsRecord,
): { runtime: ModelRuntimeConfig; load: jest.Mock } => {
  const load = jest.fn(async () => record)
  return { runtime: new ModelRuntimeConfig({ load } as never), load }
}

describe('ModelRuntimeConfig', () => {
  it('按环节解析模型条目与端点信息', async () => {
    const { runtime } = runtimeOf(recordOf())
    await expect(runtime.scriptModel()).resolves.toMatchObject({
      id: 'gpt-4o-mini',
      model: 'gpt-4o-mini',
      apiFormat: ModelApiFormat.OPENAI_CHAT,
      endpoint: 'https://api.openai.com/v1',
      endpointMode: ModelEndpointMode.BASE,
      apiKey: 'sk-test',
    })
    await expect(runtime.productViewModel()).resolves.toMatchObject({
      id: 'gpt-image-1',
      supportsReferenceImages: true,
      supportsEdit: true,
    })
    await expect(runtime.clipModel()).resolves.toMatchObject({
      id: 'wan-r2v',
      maxDurationSec: 15,
      maxReferenceImages: 5,
    })
  })

  it('未配置环节时抛出 MODEL_NOT_CONFIGURED', async () => {
    const { runtime } = runtimeOf(recordOf())
    await expect(runtime.analysisModel()).rejects.toMatchObject({
      errorCode: ErrorCode.MODEL_NOT_CONFIGURED,
      status: 400,
    })
  })

  it('条目缺少密钥时提示具体模型', async () => {
    const { runtime } = runtimeOf(recordOf({ modelKeys: { 'gpt-4o-mini': null } }))
    await expect(runtime.scriptModel()).rejects.toThrow('GPT-4o mini')
  })

  it('按模型标识取视频模型，供任务轮询复用', async () => {
    const { runtime } = runtimeOf(recordOf())
    expect(runtime.currentVideoModel('wan-r2v')).toBeNull()
    await runtime.clipModel()
    expect(runtime.currentVideoModel('wan-r2v')).toMatchObject({ apiKey: 'sk-video' })
    expect(runtime.currentVideoModel('missing')).toBeNull()
  })

  it('同步方法读取最近一次加载结果，invalidate 后清空缓存并重新查库', async () => {
    const { runtime, load } = runtimeOf(recordOf())
    expect(runtime.currentAgentModel(ModelSettingCapability.VIDEO_SCRIPT)).toBeNull()
    await runtime.scriptModel()
    expect(runtime.currentAgentModel(ModelSettingCapability.VIDEO_SCRIPT)).toMatchObject({
      id: 'gpt-4o-mini',
    })
    runtime.invalidate()
    // 保存配置后清空缓存：同步读取不再返回保存前的旧值
    expect(runtime.currentAgentModel(ModelSettingCapability.VIDEO_SCRIPT)).toBeNull()
    await runtime.scriptModel()
    expect(load).toHaveBeenCalledTimes(2)
    expect(runtime.currentAgentModel(ModelSettingCapability.VIDEO_SCRIPT)).toMatchObject({
      id: 'gpt-4o-mini',
    })
  })

  it('读取在途时保存配置，在途的旧结果不写回缓存', async () => {
    const stale = recordOf()
    const fresh = recordOf()
    fresh.settings = {
      ...fresh.settings,
      models: fresh.settings.models.map(model =>
        model.id === 'gpt-image-1' ? { ...model, label: '新图像模型' } : model,
      ),
    }
    let release!: (record: ModelSettingsRecord) => void
    const load = jest.fn()
    load.mockImplementationOnce(
      () => new Promise<ModelSettingsRecord>(resolve => (release = resolve)),
    )
    load.mockResolvedValueOnce(fresh)
    const runtime = new ModelRuntimeConfig({ load } as never)

    const inFlight = runtime.productViewModel()
    runtime.invalidate()
    release(stale)
    // 发起读取时的代次已过期：调用方拿到的仍是旧快照，但缓存里保留的是保存后的新配置
    await expect(inFlight).resolves.toMatchObject({ label: 'GPT Image' })
    await expect(runtime.productViewModel()).resolves.toMatchObject({ label: '新图像模型' })
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('按标识取图像模型，标识已被删除时给出可读错误', async () => {
    const { runtime } = runtimeOf(recordOf())
    await expect(runtime.productViewModel('gpt-image-1')).resolves.toMatchObject({
      id: 'gpt-image-1',
    })
    await expect(runtime.productViewModel('gone')).rejects.toMatchObject({
      errorCode: ErrorCode.MODEL_NOT_CONFIGURED,
      message: expect.stringContaining('已被删除'),
    })
  })

  it('图像模型的编辑模型名为空串时归一为 null', async () => {
    const record = recordOf()
    const image = record.settings.models.find(model => model.id === 'gpt-image-1')
    if (image?.kind === 'image') image.editModel = ''
    const { runtime } = runtimeOf(record)
    await expect(runtime.productViewModel()).resolves.toMatchObject({ editModel: null })
  })

  it('默认视频模型缺密钥时摘要不返回默认模型 id', async () => {
    const { runtime } = runtimeOf(recordOf({ modelKeys: { 'wan-r2v': null } }))
    const summary = await runtime.summary()
    expect(summary.defaultClipModel).toBeNull()
    expect(summary.configured[ModelSettingCapability.CLIP_GENERATION]).toBe(false)
  })

  it('运行摘要包含默认模型、视频目录与配置完整度', async () => {
    const { runtime } = runtimeOf(recordOf())
    const summary = await runtime.summary()
    expect(summary.scriptModel).toMatchObject({
      id: 'gpt-4o-mini',
      apiFormat: ModelApiFormat.OPENAI_CHAT,
    })
    expect(summary.analysisModel).toBeNull()
    expect(summary.productViewModel).toMatchObject({ id: 'gpt-image-1' })
    expect(summary.shotReferenceModel).toMatchObject({ id: 'gpt-image-1' })
    expect(summary.clipModels).toHaveLength(1)
    expect(summary.defaultClipModel).toBe('wan-r2v')
    expect(summary.configured).toMatchObject({
      [ModelSettingCapability.VIDEO_SCRIPT]: true,
      [ModelSettingCapability.VIDEO_ANALYSIS]: false,
      [ModelSettingCapability.PRODUCT_VIEWS]: true,
      [ModelSettingCapability.CLIP_GENERATION]: true,
      [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: true,
    })
  })

  it('未配置分镜参考图模型时提示图像模型而非多模态', async () => {
    const record = recordOf()
    record.settings.defaults[ModelSettingCapability.SHOT_REFERENCE_IMAGE] = null
    const { runtime } = runtimeOf(record)
    const error = await runtime.shotReferenceViewModel().catch((failure: unknown) => failure)
    expect((error as { message: string }).message).toContain('图像模型')
    expect((error as { message: string }).message).not.toContain('多模态')
  })
})
