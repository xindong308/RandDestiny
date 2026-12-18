/**
 * @file 角色设定图生成执行服务测试
 * @description 用 mock 图像模型、mock 存储与内存仓储验证设定图队列任务的执行：正常完成时写入存储、登记并自动按角色选用，按任务数据定格的模型标识生成，带用户图片与当前选用的设定图作为调整基础，模型返回非图片时记为失败，整体失败时标记本轮未完成的设定图并抛出错误，角色已不在脚本中时不写入选用，过期任务跳过并标记失败。
 */
import { Logger } from '@nestjs/common'
import { ProductViewSource, ProductViewStatus } from '@knowframe/shared'
import { MockImageGenAdapter } from '@integrations/image-gen/adapters/mock.adapter'
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import { sha256 } from '@utils/hash.util'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoProductViewEntity } from '../entities/video-product-view.entity'
import { ProductViewJobService } from '../views/product-view-job.service'
import { fakeConfig, InMemoryRepository, PNG_BYTES } from './video-studio.fakes'

const CHARACTER = '林小满'

describe('ProductViewJobService', () => {
  let generations: InMemoryRepository<VideoGenerationEntity>
  let views: InMemoryRepository<VideoProductViewEntity>
  let agent: MockImageGenAdapter
  let storage: MockStorageAdapter
  let jobs: ProductViewJobService

  const seedGeneration = (overrides: Partial<VideoGenerationEntity> = {}): VideoGenerationEntity =>
    generations.seed({
      inputText: '校园悬疑短剧',
      title: '消失的晚自习',
      imageDescription: '教学楼走廊',
      imageKey: null,
      characters: [{ name: CHARACTER, persona: '高二插班生', imageUrl: null }],
      productViewIds: {},
      productViewsConfirmedIds: null,
      productViewsConfirmedAt: null,
      productViewRound: 1,
      ...overrides,
    })

  const seedPending = (
    generationId: string,
    round: number,
    note: string | null = null,
    characterName: string = CHARACTER,
  ): VideoProductViewEntity =>
    views.seed({
      generationId,
      characterName,
      view: 'sheet',
      source: ProductViewSource.GENERATED,
      round,
      status: ProductViewStatus.PENDING,
      storageKey: null,
      contentType: null,
      sha256: null,
      note,
      engine: null,
      error: null,
    })

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    jest.spyOn(Logger.prototype, 'error').mockImplementation()
    generations = new InMemoryRepository<VideoGenerationEntity>()
    views = new InMemoryRepository<VideoProductViewEntity>()
    agent = new MockImageGenAdapter()
    storage = new MockStorageAdapter()
    jobs = new ProductViewJobService(
      generations as never,
      views as never,
      agent,
      storage,
      fakeConfig({ PRODUCT_VIEW_TIMEOUT_MS: 5_000 }),
    )
  })

  afterEach(() => jest.restoreAllMocks())

  it('正常完成：设定图写入存储并登记为成功，按角色自动选用', async () => {
    const generation = seedGeneration()
    const item = seedPending(generation.id, 1)
    const call = jest.spyOn(agent, 'generateCharacterSheet')

    const result = await jobs.run({ generationId: generation.id, round: 1 }, 'job-1')

    expect(result).toEqual({ generationId: generation.id, skipped: false, sheetCount: 1 })
    expect(call).toHaveBeenCalledWith({
      idempotencyKey: `job-1-${CHARACTER}`,
      productDescription:
        '角色名：林小满\n角色人设：高二插班生\n短剧标题：消失的晚自习\n用户文案：校园悬疑短剧\n参考图片描述：教学楼走廊',
      productImage: undefined,
      previousSheet: undefined,
      note: undefined,
      timeoutMs: 5_000,
    })
    const row = views.rows.get(item.id)
    const key = `video-studio/generations/${generation.id}/characters/${item.id}.png`
    expect(row).toMatchObject({
      status: ProductViewStatus.SUCCEEDED,
      storageKey: key,
      contentType: 'image/png',
      engine: 'mock',
      error: null,
    })
    const stored = await storage.get(key)
    expect(stored).not.toBeNull()
    expect(row?.sha256).toBe(sha256(stored ?? Buffer.alloc(0)))
    expect(generations.rows.get(generation.id)?.productViewIds).toEqual({ [CHARACTER]: item.id })
  })

  it('重新生成时带上用户图片、修改意见与当前选用的设定图作为调整基础', async () => {
    await storage.put({ key: 'input.png', body: PNG_BYTES, contentType: 'image/png' })
    await storage.put({ key: 'sheet.png', body: PNG_BYTES, contentType: 'image/png' })
    const generation = seedGeneration({ imageKey: 'input.png', productViewRound: 2 })
    const previous = views.seed({
      generationId: generation.id,
      characterName: CHARACTER,
      status: ProductViewStatus.SUCCEEDED,
      storageKey: 'sheet.png',
    })
    generations.rows.get(generation.id)!.productViewIds = { [CHARACTER]: previous.id }
    const item = seedPending(generation.id, 2, '发型更利落')
    const call = jest.spyOn(agent, 'generateCharacterSheet')

    const result = await jobs.run({ generationId: generation.id, round: 2 }, 'job-2')

    expect(result.sheetCount).toBe(1)
    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({
        note: '发型更利落',
        productImage: { bytes: PNG_BYTES, extension: 'png' },
        previousSheet: { bytes: PNG_BYTES, extension: 'png' },
      }),
    )
    expect(generations.rows.get(generation.id)?.productViewIds).toEqual({ [CHARACTER]: item.id })
  })

  it('多角色一轮各生成一张，全部成功后逐个合并选用', async () => {
    const generation = seedGeneration({
      characters: [
        { name: CHARACTER, persona: '高二插班生', imageUrl: null },
        { name: '陈默', persona: '物理老师', imageUrl: null },
      ],
    })
    const first = seedPending(generation.id, 1, null, CHARACTER)
    const second = seedPending(generation.id, 1, null, '陈默')
    const call = jest.spyOn(agent, 'generateCharacterSheet')

    const result = await jobs.run({ generationId: generation.id, round: 1 }, 'job-1')

    expect(result).toEqual({ generationId: generation.id, skipped: false, sheetCount: 2 })
    expect(call).toHaveBeenCalledTimes(2)
    expect(call.mock.calls[0]?.[0].productDescription).toContain('角色名：林小满')
    expect(call.mock.calls[1]?.[0].productDescription).toContain('角色名：陈默')
    expect(generations.rows.get(generation.id)?.productViewIds).toEqual({
      [CHARACTER]: first.id,
      陈默: second.id,
    })
  })

  it('Agent 返回的不是图片时把该轮设定图记为失败，不改变选用', async () => {
    const generation = seedGeneration({ productViewIds: { [CHARACTER]: 'kept' } })
    const item = seedPending(generation.id, 1)
    jest.spyOn(agent, 'generateCharacterSheet').mockResolvedValue({
      image: { bytes: Buffer.from('not an image'), extension: 'png' },
      engine: 'agy',
      durationMs: 10,
    })

    const result = await jobs.run({ generationId: generation.id, round: 1 }, 'job-1')

    expect(result).toEqual({ generationId: generation.id, skipped: false, sheetCount: 0 })
    expect(views.rows.get(item.id)).toMatchObject({
      status: ProductViewStatus.FAILED,
      error: expect.stringContaining('不是 PNG、JPEG 或 WebP'),
      storageKey: null,
    })
    expect(generations.rows.get(generation.id)?.productViewIds).toEqual({ [CHARACTER]: 'kept' })
  })

  it('Agent 失败时把本轮未完成的设定图标记失败并抛出错误，不改变选用', async () => {
    const generation = seedGeneration({ productViewIds: { [CHARACTER]: 'kept' } })
    const item = seedPending(generation.id, 1)
    jest.spyOn(agent, 'generateCharacterSheet').mockRejectedValue(new Error('agy 超时'))

    await expect(jobs.run({ generationId: generation.id, round: 1 }, 'job-1')).rejects.toThrow(
      'agy 超时',
    )
    expect(views.rows.get(item.id)).toMatchObject({
      status: ProductViewStatus.FAILED,
      error: 'agy 超时',
    })
    expect(generations.rows.get(generation.id)?.productViewIds).toEqual({ [CHARACTER]: 'kept' })
  })

  it('用户图片已丢失时同样按整体失败处理', async () => {
    const generation = seedGeneration({ imageKey: 'gone.png' })
    const item = seedPending(generation.id, 1)
    const call = jest.spyOn(agent, 'generateCharacterSheet')
    await expect(jobs.run({ generationId: generation.id, round: 1 }, 'job-1')).rejects.toThrow(
      '图片不存在',
    )
    expect(call).not.toHaveBeenCalled()
    expect(views.rows.get(item.id)?.status).toBe(ProductViewStatus.FAILED)
  })

  it('版本号已变化的过期任务跳过，把该轮未完成的设定图标记失败', async () => {
    const generation = seedGeneration({ productViewRound: 2 })
    const stale = seedPending(generation.id, 1)
    const current = seedPending(generation.id, 2)
    const call = jest.spyOn(agent, 'generateCharacterSheet')

    const result = await jobs.run({ generationId: generation.id, round: 1 }, 'job-1')

    expect(result).toEqual({ generationId: generation.id, skipped: true, sheetCount: 0 })
    expect(call).not.toHaveBeenCalled()
    expect(views.rows.get(stale.id)).toMatchObject({
      status: ProductViewStatus.FAILED,
      error: '已被新的角色设定图操作取代',
    })
    expect(views.rows.get(current.id)?.status).toBe(ProductViewStatus.PENDING)
  })

  it('按任务数据里提交时定格的模型标识生成，执行期间切换默认模型不影响本轮', async () => {
    const generation = seedGeneration()
    seedPending(generation.id, 1)
    const call = jest.spyOn(agent, 'generateCharacterSheet')

    await jobs.run({ generationId: generation.id, round: 1, modelId: 'image-a' }, 'job-1')

    expect(call).toHaveBeenCalledWith(expect.objectContaining({ modelId: 'image-a' }))
  })

  it('角色已不在当前脚本中时不写入当前选用', async () => {
    const generation = seedGeneration({ characters: [] })
    const item = seedPending(generation.id, 1)

    const result = await jobs.run({ generationId: generation.id, round: 1 }, 'job-1')

    expect(result.sheetCount).toBe(1)
    expect(views.rows.get(item.id)?.status).toBe(ProductViewStatus.SUCCEEDED)
    expect(generations.rows.get(generation.id)?.productViewIds).toEqual({})
  })

  it('生成任务不存在或本轮没有未完成的设定图时跳过', async () => {
    const call = jest.spyOn(agent, 'generateCharacterSheet')
    expect(await jobs.run({ generationId: 'missing', round: 1 }, 'job-1')).toMatchObject({
      skipped: true,
    })
    const generation = seedGeneration()
    expect(await jobs.run({ generationId: generation.id, round: 1 }, 'job-1')).toMatchObject({
      skipped: true,
    })
    expect(call).not.toHaveBeenCalled()
  })

  it('执行期间被新的设定图操作取代时不覆盖新的选用', async () => {
    const generation = seedGeneration()
    seedPending(generation.id, 1)
    const generate = agent.generateCharacterSheet.bind(agent)
    jest.spyOn(agent, 'generateCharacterSheet').mockImplementation(async input => {
      const row = generations.rows.get(generation.id)!
      row.productViewRound = 2
      row.productViewIds = { [CHARACTER]: 'newer' }
      return generate(input)
    })

    await jobs.run({ generationId: generation.id, round: 1 }, 'job-1')

    expect(generations.rows.get(generation.id)?.productViewIds).toEqual({ [CHARACTER]: 'newer' })
  })
})
