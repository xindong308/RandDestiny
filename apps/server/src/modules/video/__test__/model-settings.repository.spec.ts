/**
 * @file 模型设置仓储测试
 * @description 验证首次读取播种（幂等）、带版本的乐观锁保存（版本不一致返回 409）与 payload 损坏时回退默认值；使用内存仓储替代数据库。
 */
import { ErrorCode, MODEL_SETTINGS_ID, type UpdateModelSettingsRequest } from '@knowframe/shared'
import { AppSettingsEntity } from '../entities/app-settings.entity'
import { ModelSettingsRepository } from '../settings/model-settings.repository'
import { InMemoryRepository } from './video-studio.fakes'

const updateInput: UpdateModelSettingsRequest = {
  defaultEngine: 'codex',
  engines: { 'video-script': 'agy', 'video-analysis': null, 'product-views': null },
  customModels: {
    'video-script': { baseUrl: 'http://llm.local:8000/v1', model: 'qwen3' },
    'video-analysis': null,
  },
  clipModels: [
    { id: 'happywan', label: 'HappyWan', resolutions: ['480P', '720P', '1080P'] },
    { id: 'wan-fast', label: '万相快速版', resolutions: ['720P', '1080P'] },
  ],
  version: 0,
}

describe('ModelSettingsRepository', () => {
  let rows: InMemoryRepository<AppSettingsEntity>
  let repository: ModelSettingsRepository

  beforeEach(() => {
    rows = new InMemoryRepository<AppSettingsEntity>()
    repository = new ModelSettingsRepository(rows as never)
  })

  it('首次读取按内置默认值播种，重复读取不重复插入', async () => {
    const record = await repository.load()
    expect(rows.rows.size).toBe(1)
    expect(record).toMatchObject({ version: 0, apiKey: null })
    expect(record.settings.defaultEngine).toBe('agy')
    expect(record.settings.customModels).toEqual({
      'video-script': null,
      'video-analysis': null,
    })
    expect(record.settings.clipModels.map(model => model.id)).toEqual([
      'happywan',
      'happywan-prime',
    ])

    await repository.load()
    expect(rows.rows.size).toBe(1)
  })

  it('保存写入设置与密钥并递增版本，返回最新内容', async () => {
    await repository.load()
    const saved = await repository.save(updateInput, 'sk-secret-1234')
    expect(saved.version).toBe(1)
    expect(saved.apiKey).toBe('sk-secret-1234')
    expect(saved.settings).toMatchObject({
      defaultEngine: 'codex',
      customModels: {
        'video-script': { baseUrl: 'http://llm.local:8000/v1', model: 'qwen3' },
        'video-analysis': null,
      },
    })
    expect(saved.settings.clipModels.map(model => model.id)).toEqual(['happywan', 'wan-fast'])
  })

  it('版本不一致时返回冲突且不覆盖对方结果', async () => {
    await repository.load()
    await repository.save(updateInput, null)

    await expect(repository.save({ ...updateInput, version: 0 }, null)).rejects.toMatchObject({
      errorCode: ErrorCode.INVALID_STATE,
      status: 409,
    })
    expect(rows.rows.get(MODEL_SETTINGS_ID)).toMatchObject({ version: 1 })
  })

  it('payload 损坏时回退默认值并保留版本，不抛错', async () => {
    rows.seed({
      id: MODEL_SETTINGS_ID,
      payload: { defaultEngine: 'gemini', engines: {} } as never,
      version: 4,
    })
    const record = await repository.load()
    expect(record.settings.defaultEngine).toBe('agy')
    expect(record.settings.clipModels).toHaveLength(2)
    expect(record).toMatchObject({ version: 4, apiKey: null })
  })
})
