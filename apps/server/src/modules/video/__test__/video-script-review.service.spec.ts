/**
 * @file 视频脚本 bot 校验测试
 * @description 验证脚本初审的幂等、自动修订与事件，以及生成前审核使用当前视觉证据、仅供用户决策，失败重试时不误用旧结果。
 */
import { Logger } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { UnrecoverableError } from 'bullmq'
import {
  BotReviewStatus,
  SCORECARD_DIMENSIONS,
  ScorecardIssueSeverity,
  ScorecardSubject,
  ScorecardVerdict,
  VIDEO_MAX_REVISION_NOTE,
  VideoGenerationStage,
  VideoGenerationStatus,
  VideoClipGuideMode,
  VideoClipSplitMode,
  type Scorecard,
} from '@knowframe/shared'
import { JobName } from '@enums/queue.enum'
import { MockReviewerAdapter } from '@integrations/reviewer/adapters/mock.adapter'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoReviewProcessor } from '../review/video-review.processor'
import { buildAutoRevisionNote } from '../studio/script-auto-revise'
import { VideoScriptReviewService } from '../studio/video-script-review.service'
import { VideoEvent, type VideoScriptSettledEvent } from '../video.events'
import { FakeQueue, fakeConfig, InMemoryRepository } from './video-studio.fakes'

const scripted = (
  overrides: Partial<VideoGenerationEntity> = {},
): Partial<VideoGenerationEntity> => ({
  status: VideoGenerationStatus.SCRIPTED,
  inputText: '校园悬疑短剧',
  imageKey: null,
  imageDescription: '',
  durationSec: 60,
  aspectRatio: '9:16',
  outputLanguage: 'zh-CN',
  title: '消失的晚自习',
  script: '剧本',
  shots: [{ startSec: 0, endSec: 60, visual: 'v', caption: 'c' }],
  videoPrompt: 'prompt',
  negativePrompt: '',
  publishCopy: null,
  hashtags: [],
  creativeBasis: null,
  attempt: 1,
  autoRevisionCount: 0,
  scriptReviewStatus: BotReviewStatus.PENDING,
  scriptReviewScorecard: null,
  scriptReviewError: null,
  scriptReviewAttempt: 1,
  scriptReviewUpdatedAt: null,
  ...overrides,
})

const reviewJob = (
  data: { generationId: string; reviewAttempt: number; production?: boolean },
  extra: { attemptsMade?: number; name?: string } = {},
) =>
  ({
    name: extra.name ?? JobName.STUDIO_SCRIPT_REVIEW,
    id: `${data.generationId}-script-review-${data.reviewAttempt}`,
    data: { ...data },
    attemptsMade: extra.attemptsMade ?? 0,
    opts: { attempts: 2 },
  }) as never

describe('VideoScriptReviewService', () => {
  let generations: InMemoryRepository<VideoGenerationEntity>
  let studioQueue: FakeQueue
  let reviewer: MockReviewerAdapter
  let service: VideoScriptReviewService
  let processor: VideoReviewProcessor
  let settled: VideoScriptSettledEvent[]
  let describeAssets: jest.Mock

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    jest.spyOn(Logger.prototype, 'error').mockImplementation()
    generations = new InMemoryRepository<VideoGenerationEntity>()
    studioQueue = new FakeQueue()
    reviewer = new MockReviewerAdapter()
    settled = []
    describeAssets = jest.fn(async () => '设定图可见两名角色')
    const events = new EventEmitter2()
    events.on(VideoEvent.SCRIPT_SETTLED, (event: VideoScriptSettledEvent) => settled.push(event))
    service = new VideoScriptReviewService(
      generations as never,
      new FakeQueue() as never,
      reviewer,
      fakeConfig({
        RAKAZO_REVIEW_TIMEOUT_MS: 4321,
        VIDEO_SCRIPT_AUTO_REVISE_ENABLED: true,
        VIDEO_SCRIPT_AUTO_REVISE_MIN_SCORE: 80,
        VIDEO_SCRIPT_AUTO_REVISE_MAX_ROUNDS: 2,
      }),
      studioQueue as never,
      events,
      { loadForRender: jest.fn(async () => ({ references: [] })) } as never,
      { describe: describeAssets } as never,
    )
    processor = new VideoReviewProcessor(service, {} as never)
  })

  afterEach(() => jest.restoreAllMocks())

  it('按脚本维度评分，评分表写回并标记 completed', async () => {
    const review = jest.spyOn(reviewer, 'review')
    const row = generations.seed(scripted())
    const data = { generationId: row.id, reviewAttempt: 1 }

    await expect(processor.process(reviewJob(data))).resolves.toEqual({
      id: row.id,
      skipped: false,
    })

    expect(review).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `${row.id}-script-review-1`,
        subject: ScorecardSubject.VIDEO_SCRIPT,
        dimensions: SCORECARD_DIMENSIONS[ScorecardSubject.VIDEO_SCRIPT],
        timeoutMs: 4321,
        material: expect.stringContaining('校园悬疑短剧'),
      }),
    )
    const saved = generations.rows.get(row.id)
    expect(saved?.scriptReviewStatus).toBe(BotReviewStatus.COMPLETED)
    expect(saved?.scriptReviewScorecard?.subject).toBe(ScorecardSubject.VIDEO_SCRIPT)
    expect(saved?.scriptReviewUpdatedAt).toBeInstanceOf(Date)
    expect(describeAssets).not.toHaveBeenCalled()
    expect(saved?.scriptReviewScorecard).not.toHaveProperty('productionHash')
  })

  it('过期的审核请求与已完成的任务跳过', async () => {
    const review = jest.spyOn(reviewer, 'review')
    const stale = generations.seed(scripted({ scriptReviewAttempt: 2 }))
    const done = generations.seed(scripted({ scriptReviewStatus: BotReviewStatus.COMPLETED }))
    for (const row of [stale, done]) {
      await expect(
        processor.process(reviewJob({ generationId: row.id, reviewAttempt: 1 })),
      ).resolves.toEqual({ id: row.id, skipped: true })
    }
    expect(review).not.toHaveBeenCalled()
  })

  it('失败时抛给队列；重试耗尽或不可重试才标记 failed', async () => {
    jest.spyOn(reviewer, 'review').mockRejectedValue(new Error('timeout'))
    const row = generations.seed(scripted())
    const data = { generationId: row.id, reviewAttempt: 1 }
    await expect(processor.process(reviewJob(data))).rejects.toThrow('timeout')
    expect(generations.rows.get(row.id)?.scriptReviewStatus).toBe(BotReviewStatus.RUNNING)

    await processor.onFailed(reviewJob(data, { attemptsMade: 1 }), new Error('timeout'))
    expect(generations.rows.get(row.id)?.scriptReviewStatus).toBe(BotReviewStatus.RUNNING)

    await processor.onFailed(reviewJob(data, { attemptsMade: 2 }), new Error('timeout'))
    expect(generations.rows.get(row.id)).toMatchObject({
      scriptReviewStatus: BotReviewStatus.FAILED,
      scriptReviewError: 'timeout',
    })

    const other = generations.seed(scripted())
    await processor.onFailed(
      reviewJob({ generationId: other.id, reviewAttempt: 1 }),
      new UnrecoverableError('bad request'),
    )
    expect(generations.rows.get(other.id)?.scriptReviewStatus).toBe(BotReviewStatus.FAILED)
    // 脚本初审结束后通知写稿方，生成前仍需完成素材审核。
    expect(settled).toEqual([
      { generationId: row.id, error: null },
      { generationId: other.id, error: null },
    ])
  })

  it('生成前审核读图失败时抛错，重试耗尽后标记为失败并保留具体原因', async () => {
    const review = jest.spyOn(reviewer, 'review')
    const row = generations.seed(scripted())
    const data = { generationId: row.id, reviewAttempt: 1, production: true }
    const failure = new Error('无法读取图片')
    describeAssets.mockRejectedValue(failure)
    await expect(processor.process(reviewJob(data))).rejects.toThrow('无法读取图片')
    await processor.onFailed(reviewJob(data, { attemptsMade: 1 }), failure)
    expect(row.scriptReviewStatus).toBe(BotReviewStatus.RUNNING)
    await processor.onFailed(reviewJob(data, { attemptsMade: 2 }), failure)
    expect(row.scriptReviewStatus).toBe(BotReviewStatus.FAILED)
    expect(row.scriptReviewError).toBe('无法读取图片')
    expect(row.scriptReviewScorecard).toBeNull()
    expect(review).not.toHaveBeenCalled()
    expect(studioQueue.jobs).toHaveLength(0)
    expect(settled).toEqual([])
  })

  it('过期的失败回报不覆盖状态', async () => {
    const row = generations.seed(scripted({ scriptReviewAttempt: 2 }))
    await service.markFailed({ generationId: row.id, reviewAttempt: 1 }, new Error('x'))
    expect(generations.rows.get(row.id)?.scriptReviewStatus).toBe(BotReviewStatus.PENDING)
    expect(settled).toEqual([])
  })

  it('没有脚本时落定为完成', async () => {
    const row = generations.seed(scripted({ script: null }))
    await service.submitQuietly(row.id)
    expect(settled).toEqual([{ generationId: row.id, error: null }])
  })

  it('未知任务名抛不可恢复错误', async () => {
    await expect(
      processor.process(reviewJob({ generationId: 'x', reviewAttempt: 1 }, { name: 'other' })),
    ).rejects.toBeInstanceOf(UnrecoverableError)
  })

  describe('校验驱动的自动修订', () => {
    const lowScorecard = (overrides: Partial<Scorecard> = {}): Scorecard => ({
      subject: ScorecardSubject.VIDEO_SCRIPT,
      verdict: ScorecardVerdict.REVISE,
      score: 68,
      dimensions: [{ key: 'script', label: '剧情与台词', score: 65, comment: '台词生硬' }],
      issues: [
        {
          type: '剧本',
          severity: ScorecardIssueSeverity.HIGH,
          description: '钩子偏弱，建议把冲突前置到第一镜',
          ref: 'S1',
        },
      ],
      summary: '钩子偏弱，需要加强前 3 秒冲突。',
      reviewer: { id: 'bot', label: 'mock bot' },
      reviewedAt: '2026-01-01T00:00:00.000Z',
      ...overrides,
    })

    it('生成前审核带视觉证据，低分建议保留给用户且不自动改稿', async () => {
      const scorecard = lowScorecard()
      const review = jest.spyOn(reviewer, 'review').mockResolvedValue({ scorecard, durationMs: 50 })
      const row = generations.seed(
        scripted({
          clipGuideMode: VideoClipGuideMode.FIRST_FRAME,
          clipSplitMode: VideoClipSplitMode.PER_SHOT,
          clipAudio: true,
        }),
      )
      const data = { generationId: row.id, reviewAttempt: 1, production: true }
      await processor.process(reviewJob(data))
      const reviewKey = `${row.id}-script-review-1-${row.scriptReviewScorecard?.productionHash?.slice(0, 32)}`
      expect(describeAssets).toHaveBeenCalledWith(
        expect.objectContaining({ id: row.id }),
        { references: [] },
        reviewKey,
      )
      expect(review.mock.calls[0]![0].idempotencyKey).toBe(reviewKey)
      const material = review.mock.calls[0]![0].material
      expect(material).toContain('生成前素材核查')
      expect(material).toContain('角色设定图')
      expect(review.mock.calls[0]![0].guidance).toContain('题材节拍')
      expect(row.scriptReviewScorecard?.productionHash).toMatch(/^[a-f0-9]{64}$/)
      expect(row.scriptReviewScorecard?.issues).toEqual(scorecard.issues)
      expect(row).toMatchObject({
        status: VideoGenerationStatus.SCRIPTED,
        scriptReviewStatus: BotReviewStatus.COMPLETED,
        attempt: 1,
        autoRevisionCount: 0,
      })
      expect(studioQueue.jobs).toHaveLength(0)
      expect(settled).toEqual([])
    })

    it('校验通过时落定并触发脚本 settled 事件', async () => {
      jest.spyOn(reviewer, 'review').mockResolvedValue({
        scorecard: lowScorecard({ verdict: ScorecardVerdict.PASS, score: 92, issues: [] }),
        durationMs: 50,
      })
      const row = generations.seed(scripted())

      await processor.process(reviewJob({ generationId: row.id, reviewAttempt: 1 }))

      expect(studioQueue.jobs).toHaveLength(0)
      expect(settled).toEqual([{ generationId: row.id, error: null }])
    })

    it('校验未达标时自动推进为 scripting、递增轮次并带着问题投递重写任务', async () => {
      const scorecard = lowScorecard()
      jest.spyOn(reviewer, 'review').mockResolvedValue({ scorecard, durationMs: 50 })
      const row = generations.seed(scripted({ attempt: 1, autoRevisionCount: 0 }))

      await processor.process(reviewJob({ generationId: row.id, reviewAttempt: 1 }))

      const saved = generations.rows.get(row.id)
      expect(saved).toMatchObject({
        status: VideoGenerationStatus.SCRIPTING,
        attempt: 2,
        autoRevisionCount: 1,
        scriptReviewStatus: BotReviewStatus.COMPLETED,
      })
      expect(studioQueue.jobs).toHaveLength(1)
      expect(studioQueue.jobs[0]).toMatchObject({
        name: JobName.STUDIO_SCRIPT,
        opts: expect.objectContaining({ jobId: `${row.id}-script-2`, attempts: 1 }),
        data: {
          generationId: row.id,
          attempt: 2,
          revisionNote: expect.stringContaining('钩子'),
        },
      })
      expect(settled).toEqual([])
    })

    it('修订轮次耗尽后不再自动改稿', async () => {
      jest
        .spyOn(reviewer, 'review')
        .mockResolvedValue({ scorecard: lowScorecard(), durationMs: 50 })
      const row = generations.seed(scripted({ attempt: 3, autoRevisionCount: 2 }))

      await processor.process(reviewJob({ generationId: row.id, reviewAttempt: 1 }))

      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.SCRIPTED)
      expect(studioQueue.jobs).toHaveLength(0)
      expect(settled).toEqual([{ generationId: row.id, error: null }])
    })

    it('渲染中的任务不自动改稿', async () => {
      jest
        .spyOn(reviewer, 'review')
        .mockResolvedValue({ scorecard: lowScorecard(), durationMs: 50 })
      const row = generations.seed(scripted({ status: VideoGenerationStatus.RENDERING }))

      await processor.process(reviewJob({ generationId: row.id, reviewAttempt: 1 }))

      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.RENDERING)
      expect(studioQueue.jobs).toHaveLength(0)
      expect(settled).toEqual([])
    })

    it('自动改稿入队失败时标记任务失败（脚本阶段），不影响评分表保存', async () => {
      jest
        .spyOn(reviewer, 'review')
        .mockResolvedValue({ scorecard: lowScorecard(), durationMs: 50 })
      jest.spyOn(studioQueue, 'add').mockRejectedValue(new Error('queue down'))
      const row = generations.seed(scripted())

      await expect(
        processor.process(reviewJob({ generationId: row.id, reviewAttempt: 1 })),
      ).resolves.toEqual({ id: row.id, skipped: false })

      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.FAILED,
        failedStage: VideoGenerationStage.SCRIPT,
        scriptReviewStatus: BotReviewStatus.COMPLETED,
      })
      expect(settled).toEqual([{ generationId: row.id, error: expect.stringContaining('queue') }])
    })

    it('buildAutoRevisionNote 超长时截断到上限', () => {
      const note = buildAutoRevisionNote(
        lowScorecard({
          summary: '长'.repeat(1200),
        }),
      )
      expect(note.length).toBeLessThanOrEqual(VIDEO_MAX_REVISION_NOTE)
      expect(note.endsWith('…')).toBe(true)
    })
  })
})
