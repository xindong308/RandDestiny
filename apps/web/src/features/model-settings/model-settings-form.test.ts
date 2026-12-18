/**
 * @file 模型设置表单转换测试
 * @description 覆盖视图到表单的转换、逐模型密钥的提交语义与复用已保存密钥时携带的模型标识、新增模型的格式与地址预填、模型 ID 到模型标识的归一化、按类型过滤 API 格式，以及保存前校验（标识、格式、地址、缺密钥、默认模型与画质）。
 */
import { describe, expect, it } from 'vitest'
import {
  ModelApiFormat,
  ModelEndpointMode,
  ModelKind,
  ModelSettingCapability,
  type ModelSettingsView,
} from '@knowframe/shared'
import {
  apiFormatsOfKind,
  buildUpdateRequest,
  findFormProblem,
  hasImageCapabilities,
  keyReuseFields,
  modelsOfKind,
  newModel,
  normalizeModelId,
  toFormValues,
} from './model-settings-form'

const VIEW: ModelSettingsView = {
  models: [
    {
      id: 'gpt-4o-mini',
      label: 'GPT-4o mini',
      kind: ModelKind.LLM,
      model: 'gpt-4o-mini',
      apiFormat: ModelApiFormat.OPENAI_CHAT,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      endpointMode: ModelEndpointMode.FULL,
      hasApiKey: true,
      apiKeyMasked: '****abcd',
    },
    {
      id: 'gpt-image-1',
      label: 'GPT Image',
      kind: ModelKind.IMAGE,
      model: 'gpt-image-1',
      apiFormat: ModelApiFormat.OPENAI_IMAGES,
      endpoint: 'https://api.openai.com/v1',
      endpointMode: ModelEndpointMode.BASE,
      supportsReferenceImages: true,
      supportsEdit: true,
      editModel: null,
      hasApiKey: true,
      apiKeyMasked: '****wxyz',
    },
    {
      id: 'wan-r2v',
      label: '万相参考生视频',
      kind: ModelKind.VIDEO,
      model: 'wan2.7-r2v',
      apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
      endpoint: 'https://dashscope.aliyuncs.com',
      endpointMode: ModelEndpointMode.BASE,
      resolutions: ['720P', '1080P'],
      maxDurationSec: 15,
      maxReferenceImages: 5,
      supportsFirstFrame: true,
      supportsAudio: false,
      hasApiKey: true,
      apiKeyMasked: '****1234',
    },
  ],
  defaults: {
    [ModelSettingCapability.VIDEO_SCRIPT]: 'gpt-4o-mini',
    [ModelSettingCapability.VIDEO_ANALYSIS]: null,
    [ModelSettingCapability.PRODUCT_VIEWS]: 'gpt-image-1',
    [ModelSettingCapability.CLIP_GENERATION]: 'wan-r2v',
    [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: null,
    clipResolution: '720P',
  },
  version: 3,
  updatedAt: '2026-12-15T00:00:00.000Z',
}

describe('toFormValues', () => {
  it('逐条目密钥留空，并记录是否已保存密钥', () => {
    const values = toFormValues(VIEW)
    expect(values.models[0]).toMatchObject({ apiKey: '', hasSavedKey: true, clearApiKey: false })
    expect(values.models).toHaveLength(3)
    expect(modelsOfKind(values.models, ModelKind.VIDEO)).toHaveLength(1)
    expect(values.models[2]).toMatchObject({
      resolutions: ['720P', '1080P'],
      maxDurationSec: 15,
      supportsFirstFrame: true,
    })
    expect(values.defaults[ModelSettingCapability.CLIP_GENERATION]).toBe('wan-r2v')
  })
})

describe('buildUpdateRequest', () => {
  it('填写密钥才提交 apiKey，勾选清空只提交 clearApiKey', () => {
    const values = toFormValues(VIEW)
    values.models[0]!.apiKey = 'sk-new'
    expect(buildUpdateRequest(values).models[0]).toMatchObject({ apiKey: 'sk-new' })

    values.models[0]!.apiKey = ''
    expect(buildUpdateRequest(values).models[0]).not.toHaveProperty('apiKey')

    values.models[0]!.clearApiKey = true
    expect(buildUpdateRequest(values).models[0]).toMatchObject({ clearApiKey: true })
  })

  it('提交条目的格式、地址与视频能力字段', () => {
    const values = toFormValues(VIEW)
    const request = buildUpdateRequest(values)
    expect(request.models[2]).toMatchObject({
      id: 'wan-r2v',
      apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
      endpointMode: ModelEndpointMode.BASE,
      resolutions: ['720P', '1080P'],
      supportsAudio: false,
    })
  })

  it('保存多模态模型保留多模态类型而非文本模型', () => {
    const values = toFormValues(VIEW)
    values.models.push({
      ...values.models[0]!,
      id: 'qwen-vl-plus',
      label: '通义多模态',
      kind: ModelKind.MULTIMODAL,
      model: 'qwen-vl-plus',
      apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
    })
    const multi = buildUpdateRequest(values).models.find(model => model.id === 'qwen-vl-plus')
    expect(multi?.kind).toBe(ModelKind.MULTIMODAL)
  })
})

describe('newModel', () => {
  it('按类型预填格式、默认地址与能力默认值', () => {
    expect(newModel(ModelKind.LLM)).toMatchObject({
      kind: ModelKind.LLM,
      apiFormat: ModelApiFormat.OPENAI_CHAT,
      endpointMode: ModelEndpointMode.FULL,
      hasSavedKey: false,
    })
    expect(newModel(ModelKind.VIDEO)).toMatchObject({
      apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
      resolutions: ['720P'],
      supportsFirstFrame: true,
    })
    expect(newModel(ModelKind.IMAGE)).toMatchObject({
      apiFormat: ModelApiFormat.OPENAI_IMAGES,
      supportsReferenceImages: true,
    })
    expect(newModel(ModelKind.LLM).endpoint).toContain('https://')
  })
})

describe('hasImageCapabilities', () => {
  it('图像与多模态类型支持参考图/编辑能力，视频与文本不支持', () => {
    expect(hasImageCapabilities(ModelKind.IMAGE)).toBe(true)
    expect(hasImageCapabilities(ModelKind.MULTIMODAL)).toBe(true)
    expect(hasImageCapabilities(ModelKind.VIDEO)).toBe(false)
    expect(hasImageCapabilities(ModelKind.LLM)).toBe(false)
  })
})

describe('apiFormatsOfKind', () => {
  it('只返回该模型类型可用的格式', () => {
    expect(apiFormatsOfKind(ModelKind.VIDEO).map(item => item.id)).toEqual([
      ModelApiFormat.DASHSCOPE_VIDEO,
    ])
    expect(apiFormatsOfKind(ModelKind.LLM).map(item => item.id)).toEqual([
      ModelApiFormat.OPENAI_CHAT,
    ])
    expect(apiFormatsOfKind(ModelKind.IMAGE).map(item => item.id)).toEqual([
      ModelApiFormat.OPENAI_IMAGES,
      ModelApiFormat.DASHSCOPE_IMAGE,
    ])
    expect(apiFormatsOfKind(ModelKind.MULTIMODAL).map(item => item.id)).toEqual([
      ModelApiFormat.DASHSCOPE_IMAGE,
    ])
  })
})

describe('normalizeModelId', () => {
  it('把厂商模型 ID 归一化为小写连字符标识', () => {
    expect(normalizeModelId('GPT-4.1 Mini')).toBe('gpt-4-1-mini')
    expect(normalizeModelId('wan2.7-r2v')).toBe('wan2-7-r2v')
    expect(normalizeModelId('  Qwen_Max  ')).toBe('qwen-max')
  })
})

describe('findFormProblem', () => {
  it('没有模型时允许保存为空配置', () => {
    const values = toFormValues(VIEW)
    values.models = []
    values.defaults = {
      [ModelSettingCapability.VIDEO_SCRIPT]: null,
      [ModelSettingCapability.VIDEO_ANALYSIS]: null,
      [ModelSettingCapability.PRODUCT_VIEWS]: null,
      [ModelSettingCapability.CLIP_GENERATION]: null,
      [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: null,
      clipResolution: '720P',
    }
    expect(findFormProblem(values)).toBeNull()
  })

  it('模型标识必须符合共享 schema 且唯一', () => {
    const values = toFormValues(VIEW)
    values.models[0]!.id = 'GPT_4o'
    expect(findFormProblem(values)).toContain('小写字母')

    const duplicated = toFormValues(VIEW)
    duplicated.models.push({ ...duplicated.models[0]! })
    expect(findFormProblem(duplicated)).toContain('重复')
  })

  it('API 格式与模型类型不匹配时阻止保存', () => {
    const values = toFormValues(VIEW)
    values.models[2]!.apiFormat = ModelApiFormat.OPENAI_CHAT
    expect(findFormProblem(values)).toContain('不能用于视频模型')
  })

  it('多模态模型使用图像生成格式放行', () => {
    const values = toFormValues(VIEW)
    values.models.push({
      ...values.models[0]!,
      id: 'qwen-vl-plus',
      label: '通义多模态',
      kind: ModelKind.MULTIMODAL,
      model: 'qwen-vl-plus',
      apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
    })
    expect(findFormProblem(values)).toBeNull()
  })

  it('请求地址必须是 HTTP(S)', () => {
    const values = toFormValues(VIEW)
    values.models[0]!.endpoint = 'ftp://api.example.com'
    expect(findFormProblem(values)).toContain('http:// 或 https://')
  })

  it('条目缺少密钥时提示填写', () => {
    const values = toFormValues(VIEW)
    values.models[0]!.hasSavedKey = false
    expect(findFormProblem(values)).toContain('填写 API key')
  })

  it('默认模型类型必须匹配', () => {
    const values = toFormValues(VIEW)
    values.defaults[ModelSettingCapability.VIDEO_SCRIPT] = 'wan-r2v'
    expect(findFormProblem(values)).toContain('文本模型')
  })

  it('默认画质必须被默认视频模型支持', () => {
    const values = toFormValues(VIEW)
    values.models[2]!.resolutions = ['1080P']
    expect(findFormProblem(values)).toContain('默认画质')
  })

  it('合法配置放行', () => {
    expect(findFormProblem(toFormValues(VIEW))).toBeNull()
  })
})

describe('keyReuseFields', () => {
  it('留空密钥且已保存时带上模型标识，改填或清空密钥时都不带', () => {
    const model = toFormValues(VIEW).models[0]!
    expect(keyReuseFields(model)).toEqual({ modelId: model.id })
    expect(keyReuseFields({ ...model, apiKey: 'sk-new' })).toEqual({})
    expect(keyReuseFields({ ...model, clearApiKey: true })).toEqual({})
    expect(keyReuseFields({ ...model, hasSavedKey: false })).toEqual({})
  })
})
