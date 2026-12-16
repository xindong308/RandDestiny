/**
 * @file 模型设置迁移转换测试
 * @description 验证旧「厂商连接 + 模型目录」payload 转成逐模型端点结构的规则：继承地址与密钥、按类型推断 API 格式、丢弃引用缺失连接的模型并清空默认值，以及已是新结构时不重复转换。
 */
import { migrateModelSettingsPayload } from '@utils/model-settings-payload.util'

const oldPayload = () => ({
  providers: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      presetId: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-openai',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      presetId: 'dashscope',
      label: '阿里云百炼',
      baseUrl: 'https://dashscope.aliyuncs.com',
      apiKey: 'sk-dashscope',
    },
  ],
  models: [
    {
      id: 'gpt-4o-mini',
      label: 'GPT-4o mini',
      kind: 'llm',
      providerId: '11111111-1111-4111-8111-111111111111',
      model: 'gpt-4o-mini',
    },
    {
      id: 'gpt-image-1',
      label: 'GPT Image',
      kind: 'image',
      providerId: '11111111-1111-4111-8111-111111111111',
      model: 'gpt-image-1',
      supportsReferenceImages: true,
      supportsEdit: true,
      editModel: null,
    },
    {
      id: 'wan-r2v',
      label: '万相参考生视频',
      kind: 'video',
      providerId: '22222222-2222-4222-8222-222222222222',
      model: 'wan2.7-r2v',
      resolutions: ['720P'],
      maxDurationSec: 15,
      maxReferenceImages: 5,
      supportsFirstFrame: true,
      supportsAudio: false,
    },
  ],
  defaults: {
    'video-script': 'gpt-4o-mini',
    'video-analysis': null,
    'product-views': 'gpt-image-1',
    'clip-generation': 'wan-r2v',
    clipResolution: '720P',
  },
})

describe('migrateModelSettingsPayload', () => {
  it('模型继承所属连接的地址与密钥，并按类型推断 API 格式', () => {
    const migrated = migrateModelSettingsPayload(oldPayload())
    expect(migrated?.dropped).toBe(0)
    const models = migrated?.payload.models as Record<string, unknown>[]
    expect(models).toHaveLength(3)
    expect(models[0]).toMatchObject({
      id: 'gpt-4o-mini',
      apiFormat: 'openai-chat-completions',
      endpoint: 'https://api.openai.com/v1',
      endpointMode: 'base',
      apiKey: 'sk-openai',
    })
    expect(models[1]).toMatchObject({ apiFormat: 'openai-images', apiKey: 'sk-openai' })
    expect(models[2]).toMatchObject({
      apiFormat: 'dashscope-video',
      endpoint: 'https://dashscope.aliyuncs.com',
      apiKey: 'sk-dashscope',
    })
    expect(models.every(model => !('providerId' in model))).toBe(true)
    expect(migrated?.payload).not.toHaveProperty('providers')
    expect(migrated?.payload.defaults).toMatchObject({ 'clip-generation': 'wan-r2v' })
  })

  it('丢弃引用缺失连接的模型并清空指向它的默认值', () => {
    const payload = oldPayload()
    const rawModels = payload.models as Record<string, unknown>[]
    rawModels[2] = { ...rawModels[2], providerId: '33333333-3333-4333-8333-333333333333' }
    const migrated = migrateModelSettingsPayload(payload)
    expect(migrated?.dropped).toBe(1)
    const models = migrated?.payload.models as Record<string, unknown>[]
    expect(models.map(model => model.id)).toEqual(['gpt-4o-mini', 'gpt-image-1'])
    expect((migrated?.payload.defaults as Record<string, unknown>)['clip-generation']).toBeNull()
  })

  it('百炼的文本模型迁移到兼容模式端点', () => {
    const payload = oldPayload()
    const rawModels = payload.models as Record<string, unknown>[]
    rawModels[0] = { ...rawModels[0], providerId: '22222222-2222-4222-8222-222222222222' }
    const migrated = migrateModelSettingsPayload(payload)
    const llm = (migrated?.payload.models as Record<string, unknown>[])[0]
    expect(llm).toMatchObject({
      apiFormat: 'openai-chat-completions',
      endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      endpointMode: 'base',
    })
  })

  it('旧结构只有连接没有模型时也清理连接', () => {
    const migrated = migrateModelSettingsPayload({
      providers: oldPayload().providers,
      models: [],
      defaults: {
        'video-script': null,
        'video-analysis': null,
        'product-views': null,
        'clip-generation': null,
        clipResolution: '720P',
      },
    })
    expect(migrated?.payload).not.toHaveProperty('providers')
    expect(migrated?.payload.models).toEqual([])
  })

  it('连接缺少请求地址时按缺失连接丢弃模型', () => {
    const payload = oldPayload()
    const providers = payload.providers as Record<string, unknown>[]
    providers[0] = { ...providers[0], baseUrl: '' }
    const migrated = migrateModelSettingsPayload(payload)
    expect(migrated?.dropped).toBe(2)
    expect((migrated?.payload.defaults as Record<string, unknown>)['video-script']).toBeNull()
  })

  it('已经是新结构时不重复转换', () => {
    expect(
      migrateModelSettingsPayload({
        models: [
          {
            id: 'gpt-4o-mini',
            apiFormat: 'openai-chat-completions',
            endpoint: 'https://api.openai.com/v1',
            endpointMode: 'base',
          },
        ],
        defaults: {},
      }),
    ).toBeNull()
  })

  it('内容不是对象时跳过', () => {
    expect(migrateModelSettingsPayload(null)).toBeNull()
    expect(migrateModelSettingsPayload('broken')).toBeNull()
  })
})
