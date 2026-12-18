/**
 * @file 分镜参考图服务测试
 * @description 用内存仓储、假队列与 mock 存储验证分镜参考图的上传校验（大小、格式、尺寸）、list 映射、删除（删除记录与存储中的图片）、读出存储位置、每个镜头首帧最多 1 张与合计最多 3 张的限制，以及提交 AI 生成（新增 ai/pending 记录、版本号加 1、确定性 jobId、投递失败标记失败、整段模式与无效镜头拒绝）与渲染读取按 role 分流；不连接数据库、Redis 与外部存储。
 */
import { Logger } from '@nestjs/common'
import {
  ErrorCode,
  ShotReferenceRole,
  ShotReferenceSource,
  ShotReferenceStatus,
  VideoClipSplitMode,
  VIDEO_MAX_IMAGE_BYTES,
  VIDEO_MAX_SHOT_REFERENCES,
} from '@knowframe/shared'
import { JobName } from '@enums/queue.enum'
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import { sha256 } from '@utils/hash.util'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoShotReferenceEntity } from '../entities/video-shot-reference.entity'
import { ShotReferenceService } from '../clips/shot-reference.service'
import { FakeQueue, InMemoryRepository, PNG_BYTES } from './video-studio.fakes'

const generationDefaults: Partial<VideoGenerationEntity> = {
  clipSplitMode: VideoClipSplitMode.PER_SHOT,
  shots: [
    { startSec: 0, endSec: 2, visual: '特写', caption: '字幕一', characterNames: ['林晚'] },
    { startSec: 2, endSec: 5, visual: '全景', caption: '字幕二', characterNames: ['陈默'] },
  ],
}

const IMAGE = { buffer: PNG_BYTES, size: PNG_BYTES.length }

describe('ShotReferenceService', () => {
  let generations: InMemoryRepository<VideoGenerationEntity>
  let references: InMemoryRepository<VideoShotReferenceEntity>
  let queue: FakeQueue
  let storage: MockStorageAdapter
  let service: ShotReferenceService

  const seedGeneration = (overrides: Partial<VideoGenerationEntity> = {}): VideoGenerationEntity =>
    generations.seed({ ...generationDefaults, ...overrides })

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    generations = new InMemoryRepository<VideoGenerationEntity>()
    references = new InMemoryRepository<VideoShotReferenceEntity>()
    queue = new FakeQueue()
    storage = new MockStorageAdapter()
    service = new ShotReferenceService(
      generations as never,
      references as never,
      queue as never,
      storage,
      {
        shotReferenceViewModel: async () => ({
          apiFormat: 'openai-images',
          endpoint: 'https://api.openai.com/v1',
          endpointMode: 'base',
          apiKey: 'sk-test',
          id: 'gpt-image-1',
          label: 'GPT Image',
          model: 'gpt-image-1',
          editModel: null,
          supportsReferenceImages: true,
          supportsEdit: true,
        }),
      } as never,
    )
  })

  afterEach(() => jest.restoreAllMocks())

  it('上传合法图片：写入存储、新增一条 user/succeeded 的参考图记录并返回图片地址与列表', async () => {
    const generation = seedGeneration()
    const list = await service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, IMAGE)

    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      generationId: generation.id,
      shotIndex: 0,
      role: ShotReferenceRole.REFERENCE,
      source: ShotReferenceSource.USER,
      status: ShotReferenceStatus.SUCCEEDED,
    })
    const row = [...references.rows.values()][0]!
    expect(list[0]!.mediaUrl).toBe(
      `/api/v1/video-generations/${generation.id}/shot-references/${row.id}/image`,
    )
    expect(row).toMatchObject({
      role: ShotReferenceRole.REFERENCE,
      storageKey: `video-studio/generations/${generation.id}/shots/0/reference/${row.id}.png`,
      contentType: 'image/png',
      sha256: sha256(PNG_BYTES),
      round: null,
    })
    expect(await storage.get(row.storageKey!)).toEqual(PNG_BYTES)
    expect(await service.getImage(generation.id, row.id)).toEqual({
      key: row.storageKey,
      contentType: 'image/png',
      size: PNG_BYTES.length,
    })
    expect(queue.add).not.toHaveBeenCalled()
  })

  it('list：无记录返回空数组，有记录时按对外结构返回（含 mediaUrl 与 ISO 时间）', async () => {
    const generation = seedGeneration()
    await expect(service.list(generation.id)).resolves.toEqual([])

    await service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, IMAGE)
    const rows = await service.list(generation.id)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: expect.any(String),
      generationId: generation.id,
      shotIndex: 0,
      role: ShotReferenceRole.REFERENCE,
      source: ShotReferenceSource.USER,
      status: ShotReferenceStatus.SUCCEEDED,
      error: null,
    })
    expect(rows[0]?.mediaUrl).toContain(
      `/video-generations/${generation.id}/shot-references/`,
    )
    expect(Date.parse(rows[0]!.createdAt)).not.toBeNaN()
    expect(Date.parse(rows[0]!.updatedAt)).not.toBeNaN()
  })

  it('上传首帧：写入 storage key 含 first_frame 角色', async () => {
    const generation = seedGeneration()
    const list = await service.upload(generation.id, 0, ShotReferenceRole.FIRST_FRAME, IMAGE)
    const row = [...references.rows.values()][0]!
    expect(list[0]).toMatchObject({ role: ShotReferenceRole.FIRST_FRAME })
    expect(row.storageKey).toBe(
      `video-studio/generations/${generation.id}/shots/0/first-frame/${row.id}.png`,
    )
  })

  it('上传校验：缺少图片、超限、非图片或尺寸无法识别时返回 VALIDATION_FAILED', async () => {
    const generation = seedGeneration()
    const failed = { errorCode: ErrorCode.VALIDATION_FAILED, status: 400 }
    await expect(
      service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, undefined),
    ).rejects.toMatchObject(failed)
    await expect(
      service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, {
        buffer: PNG_BYTES,
        size: VIDEO_MAX_IMAGE_BYTES + 1,
      }),
    ).rejects.toMatchObject(failed)
    await expect(
      service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, {
        buffer: Buffer.from('not an image'),
        size: 12,
      }),
    ).rejects.toMatchObject(failed)
    expect(references.rows.size).toBe(0)
  })

  it('每个镜头最多 3 张：超限时上传与 AI 生成都被拒绝', async () => {
    const generation = seedGeneration()
    for (let i = 0; i < VIDEO_MAX_SHOT_REFERENCES; i += 1) {
      await service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, IMAGE)
    }
    const failed = { errorCode: ErrorCode.VALIDATION_FAILED, status: 400 }
    await expect(
      service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, IMAGE),
    ).rejects.toMatchObject(failed)
    await expect(service.submitGenerate(generation.id, 0, ShotReferenceRole.REFERENCE)).rejects.toMatchObject(
      failed,
    )
    expect(references.rows.size).toBe(VIDEO_MAX_SHOT_REFERENCES)
  })

  it('首帧最多 1 张：已有首帧时再次上传首帧被拒绝，但已满 3 张前仍可加参考图', async () => {
    const generation = seedGeneration()
    await service.upload(generation.id, 0, ShotReferenceRole.FIRST_FRAME, IMAGE)
    await expect(
      service.upload(generation.id, 0, ShotReferenceRole.FIRST_FRAME, IMAGE),
    ).rejects.toMatchObject({ errorCode: ErrorCode.VALIDATION_FAILED })
    await expect(
      service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, IMAGE),
    ).resolves.toHaveLength(2)
  })

  it('无效镜头序号或整段模式时拒绝操作', async () => {
    const generation = seedGeneration()
    await expect(
      service.upload(generation.id, 5, ShotReferenceRole.REFERENCE, IMAGE),
    ).rejects.toMatchObject({ errorCode: ErrorCode.VALIDATION_FAILED })
    await expect(
      service.submitGenerate(generation.id, 5, ShotReferenceRole.REFERENCE),
    ).rejects.toMatchObject({ errorCode: ErrorCode.VALIDATION_FAILED })

    const single = seedGeneration({ clipSplitMode: VideoClipSplitMode.SINGLE })
    await expect(
      service.upload(single.id, 0, ShotReferenceRole.REFERENCE, IMAGE),
    ).rejects.toMatchObject({ errorCode: ErrorCode.INVALID_STATE })
    await expect(
      service.submitGenerate(single.id, 0, ShotReferenceRole.REFERENCE),
    ).rejects.toMatchObject({ errorCode: ErrorCode.INVALID_STATE })
  })

  it('提交 AI 生成：新增 ai/pending 记录、版本号加 1、按确定性 jobId 投递 role 与 referenceId', async () => {
    const generation = seedGeneration()
    const uploaded = await service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, IMAGE)
    const uploadedId = uploaded[0]!.id

    const list = await service.submitGenerate(generation.id, 0, ShotReferenceRole.FIRST_FRAME)
    expect(list).toHaveLength(2)
    const generated = list.find(item => item.id !== uploadedId)!
    expect(generated).toMatchObject({
      source: ShotReferenceSource.AI,
      status: ShotReferenceStatus.PENDING,
      role: ShotReferenceRole.FIRST_FRAME,
      mediaUrl: null,
    })
    expect(queue.add).toHaveBeenCalledTimes(1)
    expect(queue.add).toHaveBeenCalledWith(
      JobName.SHOT_REFERENCE_GENERATE,
      {
        generationId: generation.id,
        shotIndex: 0,
        referenceId: generated.id,
        round: 1,
        role: ShotReferenceRole.FIRST_FRAME,
        modelId: 'gpt-image-1',
      },
      expect.objectContaining({ jobId: `${generation.id}-shotref-0-1` }),
    )

    const list2 = await service.submitGenerate(generation.id, 0, ShotReferenceRole.REFERENCE)
    expect(list2).toHaveLength(3)
    expect(queue.jobs[1]?.opts.jobId).toBe(`${generation.id}-shotref-0-2`)
    expect(queue.jobs[1]?.data).toEqual({
      generationId: generation.id,
      shotIndex: 0,
      referenceId: list2[2]!.id,
      round: 2,
      role: ShotReferenceRole.REFERENCE,
      modelId: 'gpt-image-1',
    })
  })

  it('投递失败时把本轮参考图标记为失败并抛出错误', async () => {
    const generation = seedGeneration()
    queue.add.mockRejectedValueOnce(new Error('redis down'))

    await expect(
      service.submitGenerate(generation.id, 1, ShotReferenceRole.REFERENCE),
    ).rejects.toThrow('redis down')
    const row = [...references.rows.values()][0]!
    expect(row).toMatchObject({
      shotIndex: 1,
      status: ShotReferenceStatus.FAILED,
      error: '下发任务失败：redis down',
    })
  })

  it('删除记录并删除存储中的图片；删除不存在的图片返回 NOT_FOUND', async () => {
    const generation = seedGeneration()
    const list = await service.upload(generation.id, 0, ShotReferenceRole.REFERENCE, IMAGE)
    const referenceId = list[0]!.id
    const key = [...references.rows.values()][0]!.storageKey!

    await expect(service.remove(generation.id, referenceId)).resolves.toEqual([])
    expect(references.rows.size).toBe(0)
    expect(await storage.get(key)).toBeNull()
    await expect(service.remove(generation.id, referenceId)).rejects.toMatchObject({
      errorCode: ErrorCode.NOT_FOUND,
    })
  })

  it('不存在的生成任务返回 NOT_FOUND', async () => {
    const missing = '00000000-0000-4000-8000-000000000000'
    await expect(service.list(missing)).rejects.toMatchObject({ errorCode: ErrorCode.NOT_FOUND })
    await expect(
      service.upload(missing, 0, ShotReferenceRole.REFERENCE, IMAGE),
    ).rejects.toMatchObject({ errorCode: ErrorCode.NOT_FOUND })
    await expect(
      service.submitGenerate(missing, 0, ShotReferenceRole.REFERENCE),
    ).rejects.toMatchObject({ errorCode: ErrorCode.NOT_FOUND })
  })

  it('渲染读取：succeededShotImages 只返回已生成成功镜头并按 role 分流首帧与参考图', async () => {
    const generation = seedGeneration()
    await service.upload(generation.id, 1, ShotReferenceRole.FIRST_FRAME, IMAGE)
    await service.upload(generation.id, 1, ShotReferenceRole.REFERENCE, IMAGE)

    const result = await service.succeededShotImages(generation)
    expect(result[1]?.firstFrame).toMatchObject({
      sha256: sha256(PNG_BYTES),
      extension: 'png',
    })
    expect(result[1]?.references).toHaveLength(1)
    expect(result[1]?.references[0]).toMatchObject({
      sha256: sha256(PNG_BYTES),
      extension: 'png',
    })
    expect(result[0]).toBeUndefined()
  })
})