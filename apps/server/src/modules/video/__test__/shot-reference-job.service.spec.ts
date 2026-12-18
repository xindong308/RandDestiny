/**
 * @file 分镜参考图生成执行服务测试
 * @description 用 mock 图像模型、mock 存储与内存仓储验证分镜参考图队列任务的执行：正常完成时按 current 分镜画面、出场角色的已确认设定图、上一分镜已生成成功的首帧与任务风格提示词，并按 role 微调提示词生成后写入存储、登记为成功；生成失败标记失败并抛出错误交给队列重试；失败后重跑同一轮按跳过处理（记录已标记失败）；生成任务不存在或目标记录缺失时跳过；不连接数据库与 Redis。
 */
import { Logger } from '@nestjs/common'
import {
  ProductViewSource,
  ProductViewStatus,
  ShotReferenceRole,
  ShotReferenceSource,
  ShotReferenceStatus,
} from '@knowframe/shared'
import { MockImageGenAdapter } from '@integrations/image-gen/adapters/mock.adapter'
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import { sha256 } from '@utils/hash.util'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoProductViewEntity } from '../entities/video-product-view.entity'
import type { VideoShotReferenceEntity } from '../entities/video-shot-reference.entity'
import { ShotReferenceJobService, shotReferencePrompt } from '../clips/shot-reference-job.service'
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
    role: ShotReferenceRole,
    round = 1,
  ): VideoShotReferenceEntity =>
    references.seed({
      generationId,
      shotIndex,
      role,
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
    role: ShotReferenceRole = ShotReferenceRole.FIRST_FRAME,
    bytes: Buffer = PNG_BYTES,
  ): Promise<VideoShotReferenceEntity> => {
    const row = references.seed({
      generationId,
      shotIndex,
      role,
      source: ShotReferenceSource.AI,
      round: 1,
      status: ShotReferenceStatus.SUCCEEDED,
      contentType: 'image/png',
      sha256: sha256(bytes),
      engine: 'mock',
      error: null,
    })
    const roleDir = role === ShotReferenceRole.FIRST_FRAME ? 'first-frame' : 'reference'
    row.storageKey = `video-studio/generations/${generationId}/shots/${shotIndex}/${roleDir}/${row.id}.png`
    await storage.put({ key: row.storageKey, body: bytes, contentType: 'image/png' })
    return row
  }

  const runData = (
    generationId: string,
    item: VideoShotReferenceEntity,
  ): {
    generationId: string
    shotIndex: number
    referenceId: string
    round: number
    role: ShotReferenceRole
  } => ({
    generationId,
    shotIndex: item.shotIndex,
    referenceId: item.id,
    round: item.round ?? 1,
    role: item.role,
  })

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
    const item = seedPending(generation.id, 0, ShotReferenceRole.REFERENCE)
    const call = jest.spyOn(agent, 'generateShotReference')

    const result = await jobs.run(runData(generation.id, item), 'job-1')

    expect(result).toEqual({ generationId: generation.id, skipped: false })
    expect(call).toHaveBeenCalledWith({
      idempotencyKey: 'job-1',
      shotDescription: shotReferencePrompt(ShotReferenceRole.REFERENCE, '特写\n字幕一'),
      characterSheets: [{ bytes: PNG_BYTES, extension: 'png' }],
      previousReference: undefined,
      stylePrompt: '写实电影感',
      timeoutMs: 5_000,
    })
    const key = `video-studio/generations/${generation.id}/shots/0/reference/${item.id}.png`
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

  it('首帧角色按 role 微调提示词并写入 first_frame 存储 key', async () => {
    const generation = seedGeneration()
    const item = seedPending(generation.id, 0, ShotReferenceRole.FIRST_FRAME)
    const call = jest.spyOn(agent, 'generateShotReference')

    await jobs.run(runData(generation.id, item), 'job-1')

    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({
        shotDescription: shotReferencePrompt(ShotReferenceRole.FIRST_FRAME, '特写\n字幕一'),
      }),
    )
    const row = references.rows.get(item.id)!
    expect(row.storageKey).toBe(
      `video-studio/generations/${generation.id}/shots/0/first-frame/${item.id}.png`,
    )
  })

  it('非首镜头带上一个分镜已生成成功的首帧用于画面衔接；无首帧时退回最近一张参考图', async () => {
    const generation = seedGeneration()
    const view = await seedConfirmedView(generation.id, CHARACTER)
    generation.productViewsConfirmedIds = { [CHARACTER]: view.id }
    await seedSucceededReference(generation.id, 0, ShotReferenceRole.REFERENCE)
    const firstFrame = await seedSucceededReference(generation.id, 0, ShotReferenceRole.FIRST_FRAME)
    const item = seedPending(generation.id, 1, ShotReferenceRole.REFERENCE)
    const call = jest.spyOn(agent, 'generateShotReference')

    await jobs.run(runData(generation.id, item), 'job-2')

    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({
        previousReference: { bytes: PNG_BYTES, extension: 'png' },
        shotDescription: shotReferencePrompt(ShotReferenceRole.REFERENCE, '全景\n字幕二'),
      }),
    )
    const storageKey = [...references.rows.values()].find(
      row => row.id === firstFrame.id,
    )!.storageKey
    expect(storageKey).toBe(
      `video-studio/generations/${generation.id}/shots/0/first-frame/${firstFrame.id}.png`,
    )
  })

  it('生成失败：把本记录标记为失败并抛出错误交给队列重试', async () => {
    const generation = seedGeneration()
    const item = seedPending(generation.id, 0, ShotReferenceRole.REFERENCE)
    jest.spyOn(agent, 'generateShotReference').mockRejectedValue(new Error('agy 超时'))

    await expect(jobs.run(runData(generation.id, item), 'job-1')).rejects.toThrow('agy 超时')
    expect(references.rows.get(item.id)).toMatchObject({
      status: ShotReferenceStatus.FAILED,
      error: 'agy 超时',
    })
  })

  it('失败后同记录重跑按跳过处理，保持失败', async () => {
    const generation = seedGeneration()
    const item = seedPending(generation.id, 0, ShotReferenceRole.REFERENCE)
    jest.spyOn(agent, 'generateShotReference').mockRejectedValue(new Error('agy 失效'))

    await expect(jobs.run(runData(generation.id, item), 'job-1')).rejects.toThrow('agy 失效')

    const retried = await jobs.run(runData(generation.id, item), 'job-1')
    expect(retried).toEqual({ generationId: generation.id, skipped: true })
    expect(references.rows.get(item.id)).toMatchObject({ status: ShotReferenceStatus.FAILED })
  })

  it('生成任务不存在或目标记录缺失时跳过', async () => {
    const call = jest.spyOn(agent, 'generateShotReference')
    const missing = references.seed({
      id: '00000000-0000-4000-8000-00000000000a',
      generationId: '00000000-0000-4000-8000-00000000000b',
      shotIndex: 0,
      role: ShotReferenceRole.REFERENCE,
      source: ShotReferenceSource.AI,
      round: 1,
      status: ShotReferenceStatus.PENDING,
    })
    expect(
      await jobs.run(
        {
          generationId: 'missing',
          shotIndex: 0,
          referenceId: missing.id,
          round: 1,
          role: ShotReferenceRole.REFERENCE,
        },
        'job-1',
      ),
    ).toEqual({ generationId: 'missing', skipped: true })

    const generation = seedGeneration()
    expect(
      await jobs.run(
        {
          generationId: generation.id,
          shotIndex: 0,
          referenceId: missing.id,
          round: 1,
          role: ShotReferenceRole.REFERENCE,
        },
        'job-1',
      ),
    ).toEqual({ generationId: generation.id, skipped: true })
    expect(call).not.toHaveBeenCalled()
  })
})