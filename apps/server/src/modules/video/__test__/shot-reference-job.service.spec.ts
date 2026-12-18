/**
 * @file 分镜参考图生成执行服务测试
 * @description 用 mock 图像模型、mock 存储与内存仓储验证分镜参考图队列任务的执行：正常完成时按当前分镜画面、出场角色的已确认设定图、上一分镜参考图与任务风格提示词生成并写入存储、登记为成功；生成失败标记失败并抛出错误交给队列重试；失败后重跑同一轮按跳过处理（未完成项已被标记失败）；过期轮次跳过并标记失败；不连接数据库与 Redis。
 */
import { Logger } from '@nestjs/common'
import { ProductViewSource, ProductViewStatus, ShotReferenceSource, ShotReferenceStatus } from '@knowframe/shared'
import { MockImageGenAdapter } from '@integrations/image-gen/adapters/mock.adapter'
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import { sha256 } from '@utils/hash.util'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoProductViewEntity } from '../entities/video-product-view.entity'
import type { VideoShotReferenceEntity } from '../entities/video-shot-reference.entity'
import { ShotReferenceJobService } from '../clips/shot-reference-job.service'
import { fakeConfig, InMemoryRepository, PNG_BYTES } from './video-studio.fakes'

const CHARACTER = '林晚'

describe('ShotReferenceJobService', () => {
  let generations: InMemoryRepository<VideoGenerationEntity>
  let references: InMemoryRepository<VideoShotReferenceEntity>
  let views: InMemoryRepository<VideoProductViewEntity>
  let agent: MockImageGenAdapter
  let storage: MockStorageAdapter
  let jobs: ShotReferenceJobService

  const seedGeneration = (overrides: Partial<VideoGenerationEntity> = {}): VideoGenerationEntity =>
    generations.seed({
      videoPrompt: '写实电影感',
      characters: [{ name: CHARACTER, persona: '高二插班生', imageUrl: null }],
      productViewsConfirmedIds: {},
      shots: [
        { startSec: 0, endSec: 2, visual: '特写', caption: '字幕一', characterNames: [CHARACTER] },
        { startSec: 2, endSec: 5, visual: '全景', caption: '字幕二', characterNames: [CHARACTER] },
      ],
      ...overrides,
    })

  const seedPending = (
    generationId: string,
    shotIndex: number,
    round: number,
  ): VideoShotReferenceEntity =>
    references.seed({
      generationId,
      shotIndex,
      source: ShotReferenceSource.AI,
      round,
      status: ShotReferenceStatus.PENDING,
      storageKey: null,
      contentType: null,
      sha256: null,
      engine: null,
      error: null,
    })

  const seedSucceededReference = async (
    generationId: string,
    shotIndex: number,
    bytes: Buffer = PNG_BYTES,
  ): Promise<VideoShotReferenceEntity> => {
    const row = references.seed({
      generationId,
      shotIndex,
      source: ShotReferenceSource.AI,
      round: 1,
      status: ShotReferenceStatus.SUCCEEDED,
      contentType: 'image/png',
      sha256: sha256(bytes),
      engine: 'mock',
      error: null,
    })
    row.storageKey = `video-studio/shots/${generationId}/${shotIndex}/reference.png`
    await storage.put({ key: row.storageKey, body: bytes, contentType: 'image/png' })
    return row
  }

  const seedConfirmedView = async (
    generationId: string,
    characterName: string,
    bytes: Buffer = PNG_BYTES,
  ): Promise<VideoProductViewEntity> => {
    const row = views.seed({
      generationId,
      characterName,
      view: 'sheet',
      source: ProductViewSource.GENERATED,
      round: 1,
      status: ProductViewStatus.SUCCEEDED,
      contentType: 'image/png',
      sha256: sha256(bytes),
      note: null,
      engine: 'mock',
      error: null,
    })
    row.storageKey = 'sheet.png'
    await storage.put({ key: row.storageKey, body: bytes, contentType: 'image/png' })
    return row
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    jest.spyOn(Logger.prototype, 'error').mockImplementation()
    generations = new InMemoryRepository<VideoGenerationEntity>()
    references = new InMemoryRepository<VideoShotReferenceEntity>()
    views = new InMemoryRepository<VideoProductViewEntity>()
    agent = new MockImageGenAdapter()
    storage = new MockStorageAdapter()
    jobs = new ShotReferenceJobService(
      generations as never,
      references as never,
      views as never,
      agent,
      storage,
      fakeConfig({ PRODUCT_VIEW_TIMEOUT_MS: 5_000 }),
    )
  })

  afterEach(() => jest.restoreAllMocks())

  it('正常完成：按分镜画面、已确认设定图与风格提示词生成并写入存储，登记为成功', async () => {
    const generation = seedGeneration()
    const view = await seedConfirmedView(generation.id, CHARACTER)
    generation.productViewsConfirmedIds = { [CHARACTER]: view.id }
    const item = seedPending(generation.id, 0, 1)
    const call = jest.spyOn(agent, 'generateShotReference')

    const result = await jobs.run({ generationId: generation.id, shotIndex: 0, round: 1 }, 'job-1')

    expect(result).toEqual({ generationId: generation.id, skipped: false })
    expect(call).toHaveBeenCalledWith({
      idempotencyKey: 'job-1',
      shotDescription: '特写\n字幕一',
      characterSheets: [{ bytes: PNG_BYTES, extension: 'png' }],
      previousReference: undefined,
      stylePrompt: '写实电影感',
      timeoutMs: 5_000,
    })
    const key = `video-studio/shots/${generation.id}/0/reference.png`
    const row = references.rows.get(item.id)!
    expect(row).toMatchObject({
      status: ShotReferenceStatus.SUCCEEDED,
      storageKey: key,
      contentType: 'image/png',
      engine: 'mock',
      error: null,
    })
    expect(await storage.get(key)).not.toBeNull()
    expect(row.sha256).toBe(sha256((await storage.get(key)) ?? Buffer.alloc(0)))
  })

  it('非首镜头带上一个分镜已生成成功的参考图用于画面衔接', async () => {
    const generation = seedGeneration()
    const view = await seedConfirmedView(generation.id, CHARACTER)
    generation.productViewsConfirmedIds = { [CHARACTER]: view.id }
    await seedSucceededReference(generation.id, 0)
    seedPending(generation.id, 1, 1)
    const call = jest.spyOn(agent, 'generateShotReference')

    await jobs.run({ generationId: generation.id, shotIndex: 1, round: 1 }, 'job-2')

    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({
        previousReference: { bytes: PNG_BYTES, extension: 'png' },
        shotDescription: '全景\n字幕二',
      }),
    )
  })

  it('生成失败：把本轮参考图标记为失败并抛出错误交给队列重试', async () => {
    const generation = seedGeneration()
    const item = seedPending(generation.id, 0, 1)
    jest.spyOn(agent, 'generateShotReference').mockRejectedValue(new Error('agy 超时'))

    await expect(
      jobs.run({ generationId: generation.id, shotIndex: 0, round: 1 }, 'job-1'),
    ).rejects.toThrow('agy 超时')
    expect(references.rows.get(item.id)).toMatchObject({
      status: ShotReferenceStatus.FAILED,
      error: 'agy 超时',
    })
  })

  it('重试耗尽：失败后同轮任务重跑按跳过处理，未完成项保持失败', async () => {
    const generation = seedGeneration()
    seedPending(generation.id, 0, 1)
    jest.spyOn(agent, 'generateShotReference').mockRejectedValue(new Error('agy 失效'))

    await expect(
      jobs.run({ generationId: generation.id, shotIndex: 0, round: 1 }, 'job-1'),
    ).rejects.toThrow('agy 失效')

    const retried = await jobs.run({ generationId: generation.id, shotIndex: 0, round: 1 }, 'job-1')
    expect(retried).toEqual({ generationId: generation.id, skipped: true })
    expect([...references.rows.values()][0]).toMatchObject({
      status: ShotReferenceStatus.FAILED,
    })
  })

  it('过期轮次跳过：镜头已有更新版本时把旧轮未完成项标记失败，不影响新轮', async () => {
    const generation = seedGeneration()
    const stale = seedPending(generation.id, 0, 1)
    const current = seedPending(generation.id, 0, 2)
    const call = jest.spyOn(agent, 'generateShotReference')

    const result = await jobs.run({ generationId: generation.id, shotIndex: 0, round: 1 }, 'job-1')

    expect(result).toEqual({ generationId: generation.id, skipped: true })
    expect(call).not.toHaveBeenCalled()
    expect(references.rows.get(stale.id)).toMatchObject({
      status: ShotReferenceStatus.FAILED,
      error: '已被新的分镜参考图操作取代',
    })
    expect(references.rows.get(current.id)?.status).toBe(ShotReferenceStatus.PENDING)
  })

  it('生成任务不存在或该轮没有未完成项时跳过', async () => {
    const call = jest.spyOn(agent, 'generateShotReference')
    expect(await jobs.run({ generationId: 'missing', shotIndex: 0, round: 1 }, 'job-1')).toEqual({
      generationId: 'missing',
      skipped: true,
    })
    const generation = seedGeneration()
    expect(
      await jobs.run({ generationId: generation.id, shotIndex: 0, round: 1 }, 'job-1'),
    ).toEqual({ generationId: generation.id, skipped: true })
    expect(call).not.toHaveBeenCalled()
  })
})