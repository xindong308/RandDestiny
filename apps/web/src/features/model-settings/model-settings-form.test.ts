/**
 * @file 模型设置表单转换测试
 * @description 覆盖视图到表单的填充、密钥留空与清空标记、脚本与分析各自的自定义模型切换、镜头模型目录增删后的请求体、来源文案与保存前的必填提示。
 */
import {
  CustomModelCapability,
  ModelSettingCapability,
  ModelSettingSource,
  type ModelSettingsView,
  UpdateModelSettingsRequestSchema,
} from '@knowframe/shared'
import { describe, expect, it } from 'vitest'
import {
  appendClipModel,
  buildUpdateRequest,
  CUSTOM_MODEL_OPTION,
  describeApiKeyState,
  describeEffectiveEngine,
  describeEngineChoice,
  describeSource,
  engineChoiceOptionOf,
  ENGINE_SELECT_OPTIONS,
  engineOfOption,
  engineOptionOf,
  findFormProblem,
  FOLLOW_DEFAULT_OPTION,
  isBuiltinClipModel,
  removeClipModel,
  toFormValues,
} from './model-settings-form'

const VIEW: ModelSettingsView = {
  defaultEngine: 'agy',
  engines: { 'video-script': 'codex', 'video-analysis': null, 'product-views': null },
  customModels: {
    'video-script': { baseUrl: 'https://api.example.com/v1', model: 'gpt-4o-mini' },
    'video-analysis': null,
  },
  hasApiKey: true,
  apiKeyMasked: '****9f2c',
  clipModels: [
    { id: 'happywan', label: 'HappyWan', resolutions: ['480P', '720P', '1080P'] },
    { id: 'happywan-prime', label: 'HappyWan Prime', resolutions: ['720P', '1080P'] },
  ],
  version: 3,
  updatedAt: '2026-12-01T08:00:00.000Z',
  sources: {
    defaultEngine: ModelSettingSource.ENV,
    'video-script': ModelSettingSource.DATABASE,
    'video-analysis': ModelSettingSource.DEFAULT,
    'product-views': ModelSettingSource.DEFAULT,
    clipModels: ModelSettingSource.DEFAULT,
  },
}

describe('视图与表单互转', () => {
  it('填充视图时不带出已保存的密钥，也不预置清空标记', () => {
    const values = toFormValues(VIEW)
    expect(values).toMatchObject({
      version: 3,
      defaultEngine: 'agy',
      apiKey: '',
      clearApiKey: false,
    })
    expect(values.engines).toEqual({
      'video-script': 'codex',
      'video-analysis': null,
      'product-views': null,
    })
    expect(values.customModels).toEqual({
      'video-script': { baseUrl: 'https://api.example.com/v1', model: 'gpt-4o-mini' },
      'video-analysis': null,
    })
    expect(values.clipModels).toHaveLength(2)
  })

  it('自定义模型为空时保存为 null；有值时提交地址与模型名', () => {
    const request = buildUpdateRequest(toFormValues(VIEW))
    expect(request.customModels).toEqual({
      'video-script': { baseUrl: 'https://api.example.com/v1', model: 'gpt-4o-mini' },
      'video-analysis': null,
    })
    expect(UpdateModelSettingsRequestSchema.safeParse(request).success).toBe(true)
  })
})

describe('保存请求体', () => {
  it('密钥留空时不提交 apiKey，保存后沿用已保存的密钥', () => {
    const values = toFormValues(VIEW)
    const request = buildUpdateRequest({ ...values, apiKey: '   ' })
    expect(request).not.toHaveProperty('apiKey')
    expect(request).not.toHaveProperty('clearApiKey')
    expect(request.version).toBe(3)
    expect(UpdateModelSettingsRequestSchema.safeParse(request).success).toBe(true)
  })

  it('填写新密钥时提交 apiKey', () => {
    const request = buildUpdateRequest({ ...toFormValues(VIEW), apiKey: ' sk-new ' })
    expect(request.apiKey).toBe('sk-new')
    expect(request).not.toHaveProperty('clearApiKey')
  })

  it('勾选清空时提交 clearApiKey，且不再提交残留密钥', () => {
    const request = buildUpdateRequest({
      ...toFormValues(VIEW),
      apiKey: 'sk-residual',
      clearApiKey: true,
    })
    expect(request.clearApiKey).toBe(true)
    expect(request).not.toHaveProperty('apiKey')
    expect(UpdateModelSettingsRequestSchema.safeParse(request).success).toBe(true)
  })

  it('目录新增与删除后请求体同步变化，内置条目不可删除', () => {
    const values = toFormValues(VIEW)
    const added = appendClipModel(values, {
      id: 'wan-fast',
      label: '万相快速版',
      resolutions: ['720P', '1080P'],
    })
    expect(buildUpdateRequest(added).clipModels.map(model => model.id)).toEqual([
      'happywan',
      'happywan-prime',
      'wan-fast',
    ])
    const trimmed = appendClipModel(values, {
      id: ' wan-fast ',
      label: ' 万相快速版 ',
      resolutions: ['720P'],
    })
    expect(buildUpdateRequest(trimmed).clipModels.at(-1)).toEqual({
      id: 'wan-fast',
      label: '万相快速版',
      resolutions: ['720P'],
    })
    expect(isBuiltinClipModel('happywan')).toBe(true)
    expect(removeClipModel(added, 'happywan')).toBe(added)
    const removed = removeClipModel(added, 'wan-fast')
    expect(buildUpdateRequest(removed).clipModels.map(model => model.id)).toEqual([
      'happywan',
      'happywan-prime',
    ])
  })
})

describe('来源与生效值文案', () => {
  it('来源分别显示为已保存、来自环境变量与默认值', () => {
    expect(describeSource(ModelSettingSource.DATABASE)).toBe('已保存')
    expect(describeSource(ModelSettingSource.ENV)).toBe('来自环境变量')
    expect(describeSource(ModelSettingSource.DEFAULT)).toBe('默认值')
  })

  it('已保存密钥只显示掩码', () => {
    expect(describeApiKeyState(VIEW)).toBe('已保存：****9f2c')
    expect(describeApiKeyState({ hasApiKey: false, apiKeyMasked: null })).toBe('尚未保存密钥')
    expect(describeApiKeyState({ hasApiKey: true, apiKeyMasked: null })).toBe('已保存密钥')
  })

  it('未单独选择的环节说明跟随全局默认', () => {
    const engines = toFormValues(VIEW).engines
    expect(describeEffectiveEngine(engines, 'video-script', 'agy')).toBe('codex')
    expect(describeEffectiveEngine(engines, 'video-analysis', 'agy')).toBe(
      'agy（Antigravity）（跟随全局默认）',
    )
    expect(describeEffectiveEngine(engines, 'product-views', 'codex')).toBe('codex（跟随全局默认）')
  })

  it('下拉的哨兵值与引擎互相转换', () => {
    expect(engineOptionOf(null)).toBe(FOLLOW_DEFAULT_OPTION)
    expect(engineOfOption(FOLLOW_DEFAULT_OPTION)).toBeNull()
    expect(engineOptionOf('codex')).toBe('codex')
    expect(engineOfOption('codex')).toBe('codex')
    expect(engineOfOption('unknown')).toBeNull()
  })

  it('自定义模型优先于本地引擎显示在下拉与生效文案中', () => {
    const { engines, customModels } = toFormValues(VIEW)
    expect(engineChoiceOptionOf(engines, customModels, ModelSettingCapability.VIDEO_SCRIPT)).toBe(
      CUSTOM_MODEL_OPTION,
    )
    expect(
      describeEngineChoice(engines, customModels, ModelSettingCapability.VIDEO_SCRIPT, 'agy'),
    ).toBe('自定义大模型 · gpt-4o-mini')
    expect(
      describeEngineChoice(engines, customModels, ModelSettingCapability.VIDEO_ANALYSIS, 'agy'),
    ).toBe('agy（Antigravity）（跟随全局默认）')
    expect(ENGINE_SELECT_OPTIONS.some(option => option.value === CUSTOM_MODEL_OPTION)).toBe(true)
  })
})

describe('保存前校验', () => {
  const base = toFormValues(VIEW)

  it('合法配置没有提示', () => {
    expect(findFormProblem(base)).toBeNull()
  })

  it('未启用自定义模型的环节允许地址与模型名为空', () => {
    expect(
      findFormProblem({
        ...base,
        customModels: {
          'video-script': null,
          'video-analysis': null,
        },
      }),
    ).toBeNull()
  })

  it('启用自定义模型但缺少模型名时不能保存', () => {
    expect(
      findFormProblem({
        ...base,
        customModels: {
          ...base.customModels,
          [CustomModelCapability.VIDEO_SCRIPT]: { baseUrl: 'https://x.com/v1', model: '  ' },
        },
      }),
    ).toBe('脚本生成：启用自定义模型时必须填写模型名')
  })

  it('启用自定义模型但缺少接口地址时不能保存', () => {
    expect(
      findFormProblem({
        ...base,
        customModels: {
          ...base.customModels,
          [CustomModelCapability.VIDEO_ANALYSIS]: { baseUrl: '', model: 'gpt-4o' },
        },
      }),
    ).toBe('视频分析：启用自定义模型时必须填写接口地址')
  })

  it('接口地址不是 HTTP(S) 或带用户名密码时不能保存', () => {
    const message = '脚本生成：接口地址需要 http:// 或 https:// 开头，且不能带用户名密码'
    expect(
      findFormProblem({
        ...base,
        customModels: {
          ...base.customModels,
          [CustomModelCapability.VIDEO_SCRIPT]: { baseUrl: 'ftp://a.com', model: 'gpt-4o' },
        },
      }),
    ).toBe(message)
    expect(
      findFormProblem({
        ...base,
        customModels: {
          ...base.customModels,
          [CustomModelCapability.VIDEO_SCRIPT]: {
            baseUrl: 'https://user:pass@a.com/v1',
            model: 'gpt-4o',
          },
        },
      }),
    ).toBe(message)
  })

  it('目录条目的标识、展示名与画质逐个校验', () => {
    expect(
      findFormProblem({
        ...base,
        clipModels: [{ id: 'Happy_Wan', label: '大写', resolutions: ['720P'] }],
      }),
    ).toContain('模型标识只能包含小写字母、数字与连字符')
    expect(
      findFormProblem({
        ...base,
        clipModels: [{ id: 'wan-fast', label: ' ', resolutions: ['720P'] }],
      }),
    ).toBe('请填写模型「wan-fast」的展示名')
    expect(
      findFormProblem({
        ...base,
        clipModels: [{ id: 'wan-fast', label: '万相快速版', resolutions: [] }],
      }),
    ).toBe('请为模型「wan-fast」至少选择一个画质')
    expect(
      findFormProblem({
        ...base,
        clipModels: [
          { id: 'wan-fast', label: '万相快速版', resolutions: ['720P'] },
          { id: 'wan-fast', label: '重复', resolutions: ['720P'] },
        ],
      }),
    ).toBe('模型标识「wan-fast」重复')
  })

  it('目录至少保留一个条目', () => {
    expect(findFormProblem({ ...base, clipModels: [] })).toBe('镜头模型目录至少要保留一个条目')
  })
})
