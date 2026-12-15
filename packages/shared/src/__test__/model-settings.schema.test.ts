/**
 * @file 模型设置 schema 测试
 * @description 覆盖模型设置的保存结构、更新请求、对外视图与连通性测试请求的合法与非法样例，重点验证引擎取值、地址协议、模型标识格式、目录唯一性与密钥相关规则。
 */
import { describe, expect, it } from 'vitest'
import {
  AgentEngineId,
  ModelConnectionTarget,
  ModelSettingCapability,
  ModelSettingSource,
} from '../enums/model-settings.enum'
import { VideoClipResolution } from '../enums/video-clip.enum'
import { BUILTIN_VIDEO_CLIP_MODELS } from '../constants/video-clip.constants'
import {
  BUILTIN_VIDEO_CLIP_MODEL_IDS,
  DEFAULT_VIDEO_CLIP_MODEL,
  DEFAULT_VIDEO_CLIP_RESOLUTION,
  VIDEO_CLIP_MODEL_ID_PATTERN,
} from '../constants/video-clip.constants'
import {
  AGENT_ENGINE_OPTIONS,
  DEFAULT_AGENT_ENGINE,
  DEFAULT_MODEL_SETTINGS,
  MODEL_SETTING_CAPABILITIES,
} from '../constants/model-settings.constants'
import {
  isHttpUrl,
  ModelConnectionTestRequestSchema,
  ModelSettingsSchema,
  ModelSettingsViewSchema,
  UpdateModelSettingsRequestSchema,
  VideoClipModelIdSchema,
} from '../schemas/model-settings.schema'

const CATALOG = BUILTIN_VIDEO_CLIP_MODELS.map(model => ({
  id: model.id,
  label: model.label,
  resolutions: [...model.resolutions],
}))

const baseSettings = () => ({
  defaultEngine: AgentEngineId.AGY,
  engines: {
    [ModelSettingCapability.VIDEO_SCRIPT]: null,
    [ModelSettingCapability.VIDEO_ANALYSIS]: AgentEngineId.CODEX,
    [ModelSettingCapability.PRODUCT_VIEWS]: null,
  },
  customModels: {
    [ModelSettingCapability.VIDEO_SCRIPT]: null,
    [ModelSettingCapability.VIDEO_ANALYSIS]: null,
  },
  clipModels: CATALOG,
})

describe('模型设置常量', () => {
  it('默认配置可以通过 schema 校验', () => {
    expect(ModelSettingsSchema.safeParse(DEFAULT_MODEL_SETTINGS).success).toBe(true)
  })

  it('环节、引擎与内置模型的取值唯一', () => {
    const capabilityIds = MODEL_SETTING_CAPABILITIES.map(item => item.id)
    expect(new Set(capabilityIds).size).toBe(capabilityIds.length)
    const engineIds = AGENT_ENGINE_OPTIONS.map(item => item.id)
    expect(new Set(engineIds).size).toBe(engineIds.length)
    expect(new Set(BUILTIN_VIDEO_CLIP_MODEL_IDS).size).toBe(BUILTIN_VIDEO_CLIP_MODEL_IDS.length)
    expect(BUILTIN_VIDEO_CLIP_MODEL_IDS).toContain(DEFAULT_VIDEO_CLIP_MODEL)
    expect(DEFAULT_AGENT_ENGINE).toBe(AgentEngineId.AGY)
    expect(DEFAULT_VIDEO_CLIP_RESOLUTION).toBe(VideoClipResolution.P720)
  })
})

describe('ModelSettingsSchema', () => {
  it('接受合法配置', () => {
    expect(ModelSettingsSchema.safeParse(baseSettings()).success).toBe(true)
  })

  it('拒绝重复的模型标识', () => {
    const duplicated = {
      ...baseSettings(),
      clipModels: [CATALOG[0], CATALOG[0]],
    }
    expect(ModelSettingsSchema.safeParse(duplicated).success).toBe(false)
  })

  it('拒绝非法标识与空目录', () => {
    const badId = {
      ...baseSettings(),
      clipModels: [{ id: 'Happy_Wan', label: '大写', resolutions: ['720P'] }],
    }
    expect(ModelSettingsSchema.safeParse(badId).success).toBe(false)
    expect(ModelSettingsSchema.safeParse({ ...baseSettings(), clipModels: [] }).success).toBe(false)
  })

  it('拒绝未知引擎', () => {
    expect(ModelSettingsSchema.safeParse({ ...baseSettings(), defaultEngine: 'gpt' }).success).toBe(
      false,
    )
  })

  it('某个环节配置自定义模型时必须填写地址与模型名', () => {
    const parse = (customModels: unknown): boolean =>
      ModelSettingsSchema.safeParse({ ...baseSettings(), customModels }).success
    expect(
      parse({
        [ModelSettingCapability.VIDEO_SCRIPT]: {
          baseUrl: 'https://api.example.com/v1',
          model: 'gpt-4o',
        },
        [ModelSettingCapability.VIDEO_ANALYSIS]: null,
      }),
    ).toBe(true)
    expect(
      parse({
        [ModelSettingCapability.VIDEO_SCRIPT]: {
          baseUrl: 'https://api.example.com/v1',
          model: '',
        },
        [ModelSettingCapability.VIDEO_ANALYSIS]: null,
      }),
    ).toBe(false)
    expect(
      parse({
        [ModelSettingCapability.VIDEO_SCRIPT]: { baseUrl: null, model: 'gpt-4o' },
        [ModelSettingCapability.VIDEO_ANALYSIS]: null,
      }),
    ).toBe(false)
    // 两个环节都未启用时地址可以留空
    expect(
      parse({
        [ModelSettingCapability.VIDEO_SCRIPT]: null,
        [ModelSettingCapability.VIDEO_ANALYSIS]: null,
      }),
    ).toBe(true)
  })

  it('拒绝非 HTTP 地址与带凭据的地址', () => {
    const parse = (baseUrl: string): boolean =>
      ModelSettingsSchema.safeParse({
        ...baseSettings(),
        customModels: {
          [ModelSettingCapability.VIDEO_SCRIPT]: { baseUrl, model: 'gpt-4o' },
          [ModelSettingCapability.VIDEO_ANALYSIS]: null,
        },
      }).success
    expect(parse('ftp://api.example.com')).toBe(false)
    expect(parse('https://user:pass@api.example.com')).toBe(false)
    expect(parse('http://localhost:11434/v1')).toBe(true)
  })
})

describe('VideoClipModelIdSchema', () => {
  it('接受内置标识与自定义标识', () => {
    for (const id of [...BUILTIN_VIDEO_CLIP_MODEL_IDS, 'wan-fast', 'qwen-2']) {
      expect(VideoClipModelIdSchema.safeParse(id).success).toBe(true)
    }
  })

  it('拒绝大写、下划线、过短与超长标识', () => {
    for (const id of ['Wan', 'wan_fast', 'a', 'a'.repeat(33), '-wan']) {
      expect(VideoClipModelIdSchema.safeParse(id).success).toBe(false)
    }
    expect(VIDEO_CLIP_MODEL_ID_PATTERN.test('happywan-prime')).toBe(true)
  })
})

describe('UpdateModelSettingsRequestSchema', () => {
  it('接受带版本号的更新，密钥可以省略', () => {
    const parsed = UpdateModelSettingsRequestSchema.safeParse({ ...baseSettings(), version: 3 })
    expect(parsed.success).toBe(true)
  })

  it('拒绝负数版本号与同时提交新密钥与清空标记', () => {
    const parse = (extra: Record<string, unknown>): boolean =>
      UpdateModelSettingsRequestSchema.safeParse({ ...baseSettings(), version: 0, ...extra })
        .success
    expect(parse({ version: -1 })).toBe(false)
    expect(parse({ apiKey: 'sk-new', clearApiKey: true })).toBe(false)
    expect(parse({ apiKey: 'sk-new' })).toBe(true)
    expect(parse({ clearApiKey: true })).toBe(true)
  })
})

describe('ModelSettingsViewSchema', () => {
  it('接受带掩码密钥与来源的视图', () => {
    const view = {
      ...baseSettings(),
      customModels: {
        [ModelSettingCapability.VIDEO_SCRIPT]: {
          baseUrl: 'https://api.example.com/v1',
          model: 'gpt-4o',
        },
        [ModelSettingCapability.VIDEO_ANALYSIS]: null,
      },
      hasApiKey: true,
      apiKeyMasked: '****abcd',
      version: 1,
      updatedAt: '2026-12-15T00:00:00.000Z',
      sources: {
        defaultEngine: ModelSettingSource.DATABASE,
        [ModelSettingCapability.VIDEO_SCRIPT]: ModelSettingSource.ENV,
        [ModelSettingCapability.VIDEO_ANALYSIS]: ModelSettingSource.DEFAULT,
        [ModelSettingCapability.PRODUCT_VIEWS]: ModelSettingSource.DEFAULT,
        clipModels: ModelSettingSource.DATABASE,
      },
    }
    expect(ModelSettingsViewSchema.safeParse(view).success).toBe(true)
  })
})

describe('ModelConnectionTestRequestSchema', () => {
  it('测试自定义模型时必须提供模型名', () => {
    const parse = (extra: Record<string, unknown>): boolean =>
      ModelConnectionTestRequestSchema.safeParse({
        target: ModelConnectionTarget.CUSTOM_MODEL,
        baseUrl: 'https://api.example.com/v1',
        ...extra,
      }).success
    expect(parse({ model: 'gpt-4o' })).toBe(true)
    expect(parse({})).toBe(false)
  })

  it('测试本地服务时不需要模型名，但地址必须是 HTTP(S)', () => {
    const parse = (target: ModelConnectionTarget, baseUrl: string): boolean =>
      ModelConnectionTestRequestSchema.safeParse({ target, baseUrl }).success
    expect(parse(ModelConnectionTarget.MASTRA, 'http://localhost:4111')).toBe(true)
    expect(parse(ModelConnectionTarget.COMFYUI, 'http://127.0.0.1:8188')).toBe(true)
    expect(parse(ModelConnectionTarget.MASTRA, 'file:///etc/passwd')).toBe(false)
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
