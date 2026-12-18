/**
 * @file 模型设置 schema 测试
 * @description 覆盖逐模型条目、API 格式与类型匹配、默认模型、保存请求的逐模型密钥、对外视图掩码、连通性测试与模型列表的合法与非法样例。
 */
import { describe, expect, it } from 'vitest'
import {
  ModelApiFormat,
  ModelEndpointMode,
  ModelKind,
  ModelSettingCapability,
} from '../enums/model-settings.enum'
import { VideoClipResolution } from '../enums/video-clip.enum'
import {
  DEFAULT_MODEL_SETTINGS,
  MODEL_API_FORMATS,
  MODEL_SETTING_CAPABILITIES,
} from '../constants/model-settings.constants'
import { VIDEO_CLIP_MODEL_ID_PATTERN } from '../constants/video-clip.constants'
import {
  isHttpUrl,
  ModelConnectionTestRequestSchema,
  ModelListResultSchema,
  ModelSettingsSchema,
  ModelSettingsViewSchema,
  UpdateModelSettingsRequestSchema,
  VideoClipModelIdSchema,
} from '../schemas/model-settings.schema'

const LLM = {
  id: 'gpt-4o-mini',
  label: 'GPT-4o mini',
  kind: ModelKind.LLM,
  model: 'gpt-4o-mini',
  apiFormat: ModelApiFormat.OPENAI_CHAT,
  endpoint: 'https://api.openai.com/v1/chat/completions',
  endpointMode: ModelEndpointMode.FULL,
} as const

const IMAGE = {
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
} as const

const VIDEO = {
  id: 'wan-r2v',
  label: '万相参考生视频',
  kind: ModelKind.VIDEO,
  model: 'wan2.7-r2v',
  apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
  endpoint: 'https://dashscope.aliyuncs.com',
  endpointMode: ModelEndpointMode.BASE,
  resolutions: [VideoClipResolution.P720, VideoClipResolution.P1080],
  maxDurationSec: 15,
  maxReferenceImages: 5,
  supportsFirstFrame: true,
  supportsAudio: false,
} as const

const MULTIMODAL = {
  id: 'qwen-vl-plus',
  label: '通义多模态',
  kind: ModelKind.MULTIMODAL,
  model: 'qwen-vl-plus',
  apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
  endpoint: 'https://dashscope.aliyuncs.com',
  endpointMode: ModelEndpointMode.BASE,
  supportsReferenceImages: true,
  supportsEdit: true,
  editModel: null,
} as const

const baseSettings = () => ({
  models: [LLM, IMAGE, VIDEO],
  defaults: {
    [ModelSettingCapability.VIDEO_SCRIPT]: LLM.id,
    [ModelSettingCapability.VIDEO_ANALYSIS]: null,
    [ModelSettingCapability.PRODUCT_VIEWS]: IMAGE.id,
    [ModelSettingCapability.CLIP_GENERATION]: VIDEO.id,
    [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: null,
    clipResolution: VideoClipResolution.P720,
  },
})

describe('模型设置常量', () => {
  it('默认配置可以通过 schema 校验', () => {
    expect(ModelSettingsSchema.safeParse(DEFAULT_MODEL_SETTINGS).success).toBe(true)
  })

  it('环节、API 格式与模型类型的取值唯一', () => {
    const capabilityIds = MODEL_SETTING_CAPABILITIES.map(item => item.id)
    expect(new Set(capabilityIds).size).toBe(capabilityIds.length)
    const formatIds = MODEL_API_FORMATS.map(item => item.id)
    expect(new Set(formatIds).size).toBe(formatIds.length)
    const kinds = Object.values(ModelKind)
    expect(new Set(kinds).size).toBe(kinds.length)
  })

  it('每种 API 格式声明的类型都合法且默认地址是 HTTP 地址', () => {
    for (const format of MODEL_API_FORMATS) {
      expect(Object.values(ModelKind)).toContain(format.kind)
      expect(isHttpUrl(format.defaultEndpoint)).toBe(true)
    }
  })
})

describe('ModelSettingsSchema', () => {
  it('接受合法配置', () => {
    expect(ModelSettingsSchema.safeParse(baseSettings()).success).toBe(true)
  })

  it('拒绝重复的模型标识', () => {
    expect(ModelSettingsSchema.safeParse({ ...baseSettings(), models: [LLM, LLM] }).success).toBe(
      false,
    )
  })

  it('拒绝 API 格式与模型类型不匹配', () => {
    expect(
      ModelSettingsSchema.safeParse({
        ...baseSettings(),
        models: [{ ...IMAGE, apiFormat: ModelApiFormat.OPENAI_CHAT }],
      }).success,
    ).toBe(false)
  })

  it('拒绝默认模型类型不匹配', () => {
    const settings = baseSettings()
    expect(
      ModelSettingsSchema.safeParse({
        ...settings,
        defaults: { ...settings.defaults, [ModelSettingCapability.VIDEO_SCRIPT]: IMAGE.id },
      }).success,
    ).toBe(false)
  })

  it('拒绝默认画质不被默认视频模型支持', () => {
    const settings = baseSettings()
    expect(
      ModelSettingsSchema.safeParse({
        ...settings,
        defaults: { ...settings.defaults, clipResolution: VideoClipResolution.P480 },
      }).success,
    ).toBe(false)
  })

  it('多模态模型使用图像生成格式可通过校验', () => {
    const settings = baseSettings()
    expect(
      ModelSettingsSchema.safeParse({ ...settings, models: [...settings.models, MULTIMODAL] })
        .success,
    ).toBe(true)
  })

  it('拒绝多模态模型使用非图像生成格式', () => {
    expect(
      ModelSettingsSchema.safeParse({
        ...baseSettings(),
        models: [{ ...MULTIMODAL, apiFormat: ModelApiFormat.OPENAI_CHAT }],
      }).success,
    ).toBe(false)
  })

  it('接受图像模型作为分镜参考图生成的默认模型', () => {
    const settings = baseSettings()
    expect(
      ModelSettingsSchema.safeParse({
        ...settings,
        defaults: { ...settings.defaults, [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: IMAGE.id },
      }).success,
    ).toBe(true)
  })

  it('拒绝分镜参考图生成默认模型不是图像模型', () => {
    const settings = baseSettings()
    expect(
      ModelSettingsSchema.safeParse({
        ...settings,
        defaults: { ...settings.defaults, [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: LLM.id },
      }).success,
    ).toBe(false)
  })

  it('拒绝非法标识与非法视频能力字段', () => {
    expect(
      ModelSettingsSchema.safeParse({ ...baseSettings(), models: [{ ...VIDEO, id: 'Wan_R2V' }] })
        .success,
    ).toBe(false)
    expect(
      ModelSettingsSchema.safeParse({ ...baseSettings(), models: [{ ...VIDEO, maxDurationSec: 60 }] })
        .success,
    ).toBe(false)
    expect(
      ModelSettingsSchema.safeParse({
        ...baseSettings(),
        models: [{ ...VIDEO, maxReferenceImages: -1 }],
      }).success,
    ).toBe(false)
  })

  it('拒绝非 HTTP 地址与带凭据的地址', () => {
    const parse = (endpoint: string): boolean =>
      ModelSettingsSchema.safeParse({
        ...baseSettings(),
        models: [{ ...LLM, endpoint }],
        defaults: {
          [ModelSettingCapability.VIDEO_SCRIPT]: null,
          [ModelSettingCapability.VIDEO_ANALYSIS]: null,
          [ModelSettingCapability.PRODUCT_VIEWS]: null,
          [ModelSettingCapability.CLIP_GENERATION]: null,
          [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: null,
          clipResolution: VideoClipResolution.P720,
        },
      }).success
    expect(parse('ftp://api.example.com')).toBe(false)
    expect(parse('https://user:pass@api.example.com')).toBe(false)
    expect(parse('http://localhost:11434/v1')).toBe(true)
  })
})

describe('VideoClipModelIdSchema', () => {
  it('接受自定义标识', () => {
    for (const id of ['wan-r2v', 'qwen-2', 'gpt-4o-mini']) {
      expect(VideoClipModelIdSchema.safeParse(id).success).toBe(true)
    }
  })

  it('拒绝大写、下划线、过短与超长标识', () => {
    for (const id of ['Wan', 'wan_fast', 'a', 'a'.repeat(33), '-wan']) {
      expect(VideoClipModelIdSchema.safeParse(id).success).toBe(false)
    }
    expect(VIDEO_CLIP_MODEL_ID_PATTERN.test('wan-r2v')).toBe(true)
  })
})

describe('UpdateModelSettingsRequestSchema', () => {
  it('接受带版本号的更新，逐模型密钥可以省略', () => {
    const parsed = UpdateModelSettingsRequestSchema.safeParse({
      ...baseSettings(),
      version: 3,
    })
    expect(parsed.success).toBe(true)
  })

  it('接受逐模型提交新密钥', () => {
    const settings = baseSettings()
    const parsed = UpdateModelSettingsRequestSchema.safeParse({
      ...settings,
      models: settings.models.map((model, index) =>
        index === 0 ? { ...model, apiKey: 'sk-new' } : model,
      ),
      version: 1,
    })
    expect(parsed.success).toBe(true)
  })

  it('拒绝负数版本号与同时提交新密钥和清空标记', () => {
    const settings = baseSettings()
    expect(
      UpdateModelSettingsRequestSchema.safeParse({ ...settings, version: -1 }).success,
    ).toBe(false)
    expect(
      UpdateModelSettingsRequestSchema.safeParse({
        ...settings,
        models: settings.models.map((model, index) =>
          index === 0 ? { ...model, apiKey: 'sk-new', clearApiKey: true } : model,
        ),
        version: 0,
      }).success,
    ).toBe(false)
  })
})

describe('ModelSettingsViewSchema', () => {
  it('接受带逐模型掩码的视图', () => {
    const view = {
      ...baseSettings(),
      models: baseSettings().models.map(model => ({
        ...model,
        hasApiKey: true,
        apiKeyMasked: '****abcd',
      })),
      version: 1,
      updatedAt: '2026-12-15T00:00:00.000Z',
    }
    expect(ModelSettingsViewSchema.safeParse(view).success).toBe(true)
  })

  it('拒绝缺少掩码字段的模型条目', () => {
    const view = {
      ...baseSettings(),
      models: baseSettings().models,
      version: 1,
      updatedAt: '2026-12-15T00:00:00.000Z',
    }
    expect(ModelSettingsViewSchema.safeParse(view).success).toBe(false)
  })
})

describe('ModelConnectionTestRequestSchema', () => {
  it('只需要格式、地址与地址模式', () => {
    expect(
      ModelConnectionTestRequestSchema.safeParse({
        apiFormat: ModelApiFormat.OPENAI_CHAT,
        endpoint: 'https://api.example.com/v1',
        endpointMode: ModelEndpointMode.BASE,
      }).success,
    ).toBe(true)
    expect(
      ModelConnectionTestRequestSchema.safeParse({
        apiFormat: ModelApiFormat.OPENAI_CHAT,
        endpoint: 'file:///etc/passwd',
        endpointMode: ModelEndpointMode.FULL,
      }).success,
    ).toBe(false)
  })

  it('可以带上已保存条目的模型标识以复用密钥', () => {
    expect(
      ModelConnectionTestRequestSchema.safeParse({
        apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
        endpoint: 'https://dashscope.aliyuncs.com',
        endpointMode: ModelEndpointMode.BASE,
        modelId: 'wan-r2v',
      }).success,
    ).toBe(true)
  })
})

describe('ModelListResultSchema', () => {
  it('接受模型列表与失败原因', () => {
    expect(
      ModelListResultSchema.safeParse({ models: ['gpt-4o-mini', 'qwen-max'], message: '' }).success,
    ).toBe(true)
    expect(
      ModelListResultSchema.safeParse({ models: [], message: '鉴权失败（HTTP 401）' }).success,
    ).toBe(true)
  })

  it('拒绝空模型名', () => {
    expect(ModelListResultSchema.safeParse({ models: [''], message: '' }).success).toBe(false)
  })
})

describe('isHttpUrl', () => {
  it('只接受不含凭据的 HTTP(S) 地址', () => {
    expect(isHttpUrl('https://api.example.com/v1')).toBe(true)
    expect(isHttpUrl('http://localhost:8188')).toBe(true)
    expect(isHttpUrl('https://user@api.example.com')).toBe(false)
    expect(isHttpUrl('随便一个字符串')).toBe(false)
  })
})
