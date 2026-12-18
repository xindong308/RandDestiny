/**
 * @file 模型设置仓储测试
 * @description 验证首次读取播种空配置（幂等）、按模型拆分密钥的带版本保存、版本不一致返回 409，旧快照缺失新增默认环节时补全默认值而非回退，以及 payload 损坏或仍是旧结构时回退空配置；使用内存仓储替代数据库。
 */
import { ErrorCode, MODEL_SETTINGS_ID, type UpdateModelSettingsRequest } from '@knowframe/shared'
import { AppSettingsEntity } from '../entities/app-settings.entity'
import { ModelSettingsRepository } from '../settings/model-settings.repository'
import { InMemoryRepository } from './video-studio.fakes'

const updateInput: UpdateModelSettingsRequest = {
  models: [
    {
      id: 'gpt-4o-mini',
      label: 'GPT-4o mini',
      kind: 'llm',
      model: 'gpt-4o-mini',
      apiFormat: 'openai-chat-completions',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      endpointMode: 'full',
    },
  ],
  defaults: {
    'video-script': 'gpt-4o-mini',
    'video-analysis': null,
    'product-views': null,
    'clip-generation': null,
    'shot-reference-image': null,
    clipResolution: '720P',
  },
  version: 0,
}

describe('ModelSettingsRepository', () => {
  let rows: InMemoryRepository<AppSettingsEntity>
  let repository: ModelSettingsRepository

  beforeEach(() => {
    rows = new InMemoryRepository<AppSettingsEntity>()
    repository = new ModelSettingsRepository(rows as never)
  })

  it('首次读取播种空配置，重复读取不重复插入', async () => {
    const record = await repository.load()
    expect(rows.rows.size).toBe(1)
    expect(record).toMatchObject({ version: 0, modelKeys: {} })
    expect(record.settings.models).toEqual([])

    await repository.load()
    expect(rows.rows.size).toBe(1)
  })

  it('保存写入逐模型密钥与模型条目并递增版本', async () => {
    await repository.load()
    const saved = await repository.save(updateInput, { 'gpt-4o-mini': 'sk-secret-1234' })
    expect(saved.version).toBe(1)
    expect(saved.modelKeys['gpt-4o-mini']).toBe('sk-secret-1234')
    expect(saved.settings.models.map(model => model.id)).toEqual(['gpt-4o-mini'])
    expect(saved.settings.models[0]).not.toHaveProperty('apiKey')
    expect(saved.settings.models[0]).toMatchObject({ apiFormat: 'openai-chat-completions' })
  })

  it('版本不一致时返回冲突且不覆盖对方结果', async () => {
    await repository.load()
    await repository.save(updateInput, { 'gpt-4o-mini': 'sk-1' })

    await expect(
      repository.save({ ...updateInput, version: 0 }, { 'gpt-4o-mini': 'sk-2' }),
    ).rejects.toMatchObject({
      errorCode: ErrorCode.INVALID_STATE,
      status: 409,
    })
    expect(rows.rows.get(MODEL_SETTINGS_ID)).toMatchObject({ version: 1 })
  })

  it('旧快照缺失新增默认环节时补全默认值而非回退空配置', async () => {
    rows.seed({
      id: MODEL_SETTINGS_ID,
      payload: {
        models: [
          {
            id: 'gpt-4o-mini',
            label: 'GPT-4o mini',
            kind: 'llm',
            model: 'gpt-4o-mini',
            apiFormat: 'openai-chat-completions',
            endpoint: 'https://api.openai.com/v1/chat/completions',
            endpointMode: 'full',
          },
        ],
        defaults: {
          'video-script': 'gpt-4o-mini',
          'video-analysis': null,
          'product-views': null,
          'clip-generation': null,
          clipResolution: '720P',
        },
      } as never,
      version: 3,
    })
    const record = await repository.load()
    expect(record.settings.models.map(model => model.id)).toEqual(['gpt-4o-mini'])
    expect(record.settings.defaults).toMatchObject({
      'video-script': 'gpt-4o-mini',
      'shot-reference-image': null,
      clipResolution: '720P',
    })
    expect(record).toMatchObject({ version: 3 })
  })

  it('payload 损坏或仍是旧结构时回退空配置并保留版本', async () => {
    rows.seed({
      id: MODEL_SETTINGS_ID,
      payload: {
        providers: [{ id: 'p1', presetId: 'openai', label: 'OpenAI', baseUrl: 'https://x.y' }],
        models: [{ id: 'gpt-4o-mini', label: 'GPT', kind: 'llm', providerId: 'p1', model: 'x' }],
        defaults: {},
      } as never,
      version: 4,
    })
    const record = await repository.load()
    expect(record.settings.models).toEqual([])
    expect(record).toMatchObject({ version: 4, modelKeys: {} })
  })

  it('旧多模态条目迁移为图像生成格式且不回退空配置', async () => {
    rows.seed({
      id: MODEL_SETTINGS_ID,
      payload: {
        models: [
          {
            id: 'gpt-4o-mini',
            label: 'GPT-4o mini',
            kind: 'llm',
            model: 'gpt-4o-mini',
            apiFormat: 'openai-chat-completions',
            endpoint: 'https://api.openai.com/v1/chat/completions',
            endpointMode: 'full',
          },
          {
            id: 'qwen-vl',
            label: '旧多模态',
            kind: 'multimodal',
            model: 'qwen-vl-max',
            apiFormat: 'openai-chat-completions',
            endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            endpointMode: 'base',
          },
        ],
        defaults: {
          'video-script': 'gpt-4o-mini',
          'video-analysis': null,
          'product-views': null,
          'clip-generation': null,
          'shot-reference-image': null,
          clipResolution: '720P',
        },
      } as never,
      version: 5,
    })
    const record = await repository.load()
    expect(record.settings.models.map(model => model.id)).toEqual(['gpt-4o-mini', 'qwen-vl'])
    expect(record.settings.models.find(model => model.id === 'qwen-vl')).toMatchObject({
      kind: 'multimodal',
      apiFormat: 'dashscope-image',
      supportsReferenceImages: true,
      supportsEdit: true,
      editModel: null,
    })
  })
})
