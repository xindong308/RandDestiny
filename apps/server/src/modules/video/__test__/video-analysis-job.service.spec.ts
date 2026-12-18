/**
 * @file 视频分析执行与校验测试
 * @description 验证分析任务的执行（按镜头抽帧 → Agent 按所选补充维度分析 → 回写 analyzed 与关键帧时间点 → 提交校验）、按链接分析时先下载视频并写入存储（重新分析复用已下载文件；已有的是 mock 样例视频而切换到真实下载后重新下载；下载到的不是视频时失败）、过期任务跳过、分析失败标记 failed，以及分析校验的执行（用分析时的关键帧时间点组织材料 → bot 评分表 → 回写评分表；早期结果没有运镜也能校验）、校验期间分析被重新提交时作废本次校验、过期校验跳过与重试耗尽后标记 failed。
 */
import { Logger } from '@nestjs/common'
import {
  BotReviewStatus,
  SCORECARD_DIMENSIONS,
  ScorecardSubject,
  VideoAnalysisAspect,
  VideoAnalysisOrigin,
  type VideoAnalysisResult,
  VideoAnalysisStatus,
} from '@knowframe/shared'
import { JobName } from '@enums/queue.enum'
import { MockAgentAdapter } from '@integrations/agent/adapters/mock.adapter'
import { MockReviewerAdapter } from '@integrations/reviewer/adapters/mock.adapter'
import type { PutObjectInput } from '@integrations/storage/storage.port'
import { MockVideoDownloadAdapter } from '@integrations/video-download/adapters/mock.adapter'
import type { VideoDownloadPort } from '@integrations/video-download/video-download.port'
import { normalizeAnalysisResult } from '../analysis/analysis-normalize'
import { VideoAnalysisJobService } from '../analysis/video-analysis-job.service'
import { VideoAnalysisReviewService } from '../analysis/video-analysis-review.service'
import { VideoAnalysisProcessor } from '../analysis/video-analysis.processor'
import type { ExtractFramesInput, ExtractFramesResult } from '../analysis/video-frame-extractor'
import type { VideoAnalysisEntity } from '../entities/video-analysis.entity'
import { VideoReviewProcessor } from '../review/video-review.processor'
import { analysisResultSample } from './video-analysis.fixtures'
import { FakeQueue, fakeConfig, InMemoryRepository, MP4_BYTES } from './video-studio.fakes'

const RESULT: VideoAnalysisResult = normalizeAnalysisResult(analysisResultSample(), 10)

const STORAGE_KEY = 'video-analysis/a/source.mp4'

const analysisRow = (
  overrides: Partial<VideoAnalysisEntity> = {},
): Partial<VideoAnalysisEntity> => ({
  title: '参考视频',
  sourceUrl: 'https://example.com/v',
  note: '看开场',
  origin: VideoAnalysisOrigin.UPLOAD,
  aspects: [VideoAnalysisAspect.AUDIOVISUAL, VideoAnalysisAspect.VIRALITY],
  frameTimes: null,
  storageKey: STORAGE_KEY,
  contentType: 'video/mp4',
  bytes: MP4_BYTES.length,
  sha256: 'hash',
  mediaSimulated: false,
  durationSec: null,
  width: null,
  height: null,
  status: VideoAnalysisStatus.ANALYZING,
  error: null,
  engine: null,
  result: null,
  attempt: 1,
  reviewStatus: null,
  reviewScorecard: null,
  reviewError: null,
  reviewAttempt: 0,
  reviewUpdatedAt: null,
  ...overrides,
})

const analyzedRow = (overrides: Partial<VideoAnalysisEntity> = {}): Partial<VideoAnalysisEntity> =>
  analysisRow({
    status: VideoAnalysisStatus.ANALYZED,
    durationSec: 10,
    width: 1080,
    height: 1920,
    frameTimes: [1, 4.2, 8],
    engine: 'mock',
    result: RESULT,
    reviewStatus: BotReviewStatus.PENDING,
    reviewAttempt: 1,
    ...overrides,
  })

const runJob = (data: { analysisId: string; attempt: number }) =>
  ({
    name: JobName.ANALYSIS_RUN,
    id: `${data.analysisId}-run-${data.attempt}`,
    data: { ...data },
    attemptsMade: 0,
    opts: { attempts: 1 },
  }) as never

const reviewJob = (data: { analysisId: string; reviewAttempt: number }, attemptsMade = 0) =>
  ({
    name: JobName.ANALYSIS_REVIEW,
    id: `${data.analysisId}-review-${data.reviewAttempt}`,
    data: { ...data },
    attemptsMade,
    opts: { attempts: 2 },
  }) as never

describe('视频分析执行与校验', () => {
  let analyses: InMemoryRepository<VideoAnalysisEntity>
  let reviewQueue: FakeQueue
  let storage: Map<string, Buffer>
  let agent: MockAgentAdapter
  let downloader: MockVideoDownloadAdapter
  let reviewer: MockReviewerAdapter
  let extract: jest.Mock<Promise<ExtractFramesResult>, [ExtractFramesInput]>
  let reviewService: VideoAnalysisReviewService
  let analysisProcessor: VideoAnalysisProcessor
  let reviewProcessor: VideoReviewProcessor
  let processorWith: (port: VideoDownloadPort) => VideoAnalysisProcessor

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    jest.spyOn(Logger.prototype, 'error').mockImplementation()
    analyses = new InMemoryRepository<VideoAnalysisEntity>()
    reviewQueue = new FakeQueue()
    storage = new Map([[STORAGE_KEY, MP4_BYTES]])
    agent = new MockAgentAdapter()
    downloader = new MockVideoDownloadAdapter()
    reviewer = new MockReviewerAdapter()
    extract = jest.fn<Promise<ExtractFramesResult>, [ExtractFramesInput]>(async () => ({
      probe: { durationSec: 10, width: 1080, height: 1920 },
      shots: [
        { startSec: 0, endSec: 5 },
        { startSec: 5, endSec: 10 },
      ],
      frames: [
        {
          timeSec: 2.5,
          shot: 0,
          role: 'middle' as const,
          image: { bytes: Buffer.from([1]), extension: 'jpg' as const },
        },
        {
          timeSec: 7.5,
          shot: 1,
          role: 'middle' as const,
          image: { bytes: Buffer.from([2]), extension: 'jpg' as const },
        },
      ],
    }))
    const config = fakeConfig({
      VIDEO_ANALYSIS_TIMEOUT_MS: 9000,
      VIDEO_ANALYSIS_FRAME_COUNT: 2,
      VIDEO_ANALYSIS_MAX_FRAMES: 6,
      VIDEO_ANALYSIS_SCENE_THRESHOLD: 0.3,
      VIDEO_DOWNLOAD_TIMEOUT_MS: 7000,
      RAKAZO_REVIEW_TIMEOUT_MS: 4321,
    })
    reviewService = new VideoAnalysisReviewService(
      analyses as never,
      reviewQueue as never,
      reviewer,
      config,
    )
    const storagePort = {
      put: async (input: PutObjectInput) => {
        storage.set(input.key, input.body)
        return { key: input.key }
      },
      get: async (key: string) => storage.get(key) ?? null,
      putFile: jest.fn(),
      stat: jest.fn(),
      getStream: jest.fn(),
      delete: async (key: string) => storage.delete(key),
    }
    processorWith = port =>
      new VideoAnalysisProcessor(
        new VideoAnalysisJobService(
          analyses as never,
          agent,
          storagePort,
          port,
          { extract } as never,
          reviewService,
          config,
        ),
      )
    analysisProcessor = processorWith(downloader)
    reviewProcessor = new VideoReviewProcessor({} as never, reviewService)
  })

  afterEach(() => jest.restoreAllMocks())

  it('按镜头抽帧后交给 Agent 分析，回写 analyzed 与关键帧时间点并提交第一次校验', async () => {
    const analyzeVideo = jest.spyOn(agent, 'analyzeVideo')
    const download = jest.spyOn(downloader, 'download')
    const row = analyses.seed(analysisRow())

    await expect(
      analysisProcessor.process(runJob({ analysisId: row.id, attempt: 1 })),
    ).resolves.toEqual({ analysisId: row.id, skipped: false })

    expect(extract).toHaveBeenCalledWith({
      jobKey: `${row.id}-run-1`,
      video: MP4_BYTES,
      extension: 'mp4',
      minFrames: 2,
      maxFrames: 6,
      sceneThreshold: 0.3,
    })
    expect(download).not.toHaveBeenCalled()
    expect(analyzeVideo).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `${row.id}-run-1`,
        timeoutMs: 9000,
        frames: [expect.objectContaining({ extension: 'jpg' }), expect.anything()],
        prompt: expect.stringContaining('第 2 张：0:07.5（镜头 2中段）'),
      }),
    )
    const outputSchema = analyzeVideo.mock.calls[0]?.[0].outputSchema as {
      properties: { aspects: { items: { properties: { aspect: { enum: string[] } } } } }
    }
    expect(outputSchema.properties.aspects.items.properties.aspect.enum).toEqual([
      'audiovisual',
      'virality',
    ])
    const saved = analyses.rows.get(row.id)
    expect(saved).toMatchObject({
      status: VideoAnalysisStatus.ANALYZED,
      durationSec: 10,
      width: 1080,
      height: 1920,
      frameTimes: [2.5, 7.5],
      error: null,
      reviewStatus: BotReviewStatus.PENDING,
      reviewAttempt: 1,
    })
    expect(saved?.result?.script.structure.length).toBeGreaterThan(0)
    expect(saved?.result?.cameraWork?.summary).toBeTruthy()
    expect(saved?.result?.aspects?.map(item => item.aspect)).toEqual(['audiovisual', 'virality'])
    expect(saved?.result?.tags.length).toBeGreaterThanOrEqual(10)
    expect(reviewQueue.jobs.map(job => job.opts.jobId)).toEqual([`${row.id}-review-1`])
  })

  it('按链接分析时先下载视频写入存储，重新分析复用已下载的文件', async () => {
    const download = jest.spyOn(downloader, 'download')
    const row = analyses.seed(
      analysisRow({
        origin: VideoAnalysisOrigin.LINK,
        sourceUrl: 'https://www.tiktok.com/@a/video/1',
        storageKey: null,
        contentType: null,
        bytes: null,
        sha256: null,
      }),
    )

    await expect(
      analysisProcessor.process(runJob({ analysisId: row.id, attempt: 1 })),
    ).resolves.toEqual({ analysisId: row.id, skipped: false })

    expect(download).toHaveBeenCalledWith({
      url: 'https://www.tiktok.com/@a/video/1',
      maxBytes: 100 * 1024 * 1024,
      timeoutMs: 7000,
      jobKey: `${row.id}-run-1`,
    })
    const storageKey = `video-analysis/${row.id}/source.mp4`
    const saved = analyses.rows.get(row.id)
    expect(saved).toMatchObject({
      status: VideoAnalysisStatus.ANALYZED,
      storageKey,
      contentType: 'video/mp4',
    })
    expect(saved?.bytes).toBe(storage.get(storageKey)?.length)
    expect(saved?.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(saved?.mediaSimulated).toBe(true)
    expect(extract).toHaveBeenCalledWith(
      expect.objectContaining({ video: storage.get(storageKey), extension: 'mp4' }),
    )

    analyses.rows.set(row.id, { ...saved!, status: VideoAnalysisStatus.ANALYZING, attempt: 2 })
    await analysisProcessor.process(runJob({ analysisId: row.id, attempt: 2 }))
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('已有的是 mock 样例视频时，切换到真实下载后重新分析会重新下载；真实视频直接复用', async () => {
    const real = {
      engine: { id: 'ytdlp', label: 'yt-dlp' },
      simulated: false,
      download: jest.fn(async () => ({ bytes: MP4_BYTES, extension: 'mp4' })),
    }
    const processor = processorWith(real)
    const simulated = analyses.seed(
      analysisRow({
        origin: VideoAnalysisOrigin.LINK,
        sourceUrl: 'https://www.youtube.com/shorts/abc',
        storageKey: 'video-analysis/s/source.mp4',
        sha256: 'mock-hash',
        mediaSimulated: true,
        attempt: 2,
      }),
    )
    storage.set('video-analysis/s/source.mp4', Buffer.from('sample'))

    await processor.process(runJob({ analysisId: simulated.id, attempt: 2 }))

    expect(real.download).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://www.youtube.com/shorts/abc' }),
    )
    const storageKey = `video-analysis/${simulated.id}/source.mp4`
    expect(storage.get(storageKey)).toBe(MP4_BYTES)
    expect(analyses.rows.get(simulated.id)).toMatchObject({
      status: VideoAnalysisStatus.ANALYZED,
      storageKey,
      mediaSimulated: false,
      bytes: MP4_BYTES.length,
    })
    expect(extract).toHaveBeenCalledWith(expect.objectContaining({ video: MP4_BYTES }))

    const downloaded = analyses.seed(
      analysisRow({ origin: VideoAnalysisOrigin.LINK, sourceUrl: 'https://example.com/v' }),
    )
    await processor.process(runJob({ analysisId: downloaded.id, attempt: 1 }))
    expect(real.download).toHaveBeenCalledTimes(1)
  })

  it('下载失败或下载到的不是视频时标记 failed', async () => {
    const linkRow = {
      sourceUrl: 'https://example.com/v',
      storageKey: null,
      contentType: null,
      bytes: null,
      sha256: null,
    }
    jest.spyOn(downloader, 'download').mockResolvedValueOnce({
      bytes: Buffer.from('<html></html>'),
      extension: 'mp4',
    })
    const html = analyses.seed(analysisRow(linkRow))
    await expect(
      analysisProcessor.process(runJob({ analysisId: html.id, attempt: 1 })),
    ).rejects.toThrow('不是 MP4、MOV 或 WebM 视频')
    expect(analyses.rows.get(html.id)).toMatchObject({
      status: VideoAnalysisStatus.FAILED,
      storageKey: null,
    })

    const missing = analyses.seed(analysisRow({ ...linkRow, sourceUrl: 'https://gone.invalid/v' }))
    await expect(
      analysisProcessor.process(runJob({ analysisId: missing.id, attempt: 1 })),
    ).rejects.toThrow()
    expect(analyses.rows.get(missing.id)?.status).toBe(VideoAnalysisStatus.FAILED)
    expect(extract).not.toHaveBeenCalled()
  })

  it('attempt 或状态不一致的过期任务直接跳过', async () => {
    const stale = analyses.seed(analysisRow({ attempt: 2 }))
    const done = analyses.seed(analysisRow({ status: VideoAnalysisStatus.FAILED }))
    for (const row of [stale, done]) {
      await expect(
        analysisProcessor.process(runJob({ analysisId: row.id, attempt: 1 })),
      ).resolves.toEqual({ analysisId: row.id, skipped: true })
    }
    expect(extract).not.toHaveBeenCalled()
  })

  it('Agent 结果不可用或抽帧失败时标记 failed 并抛给队列', async () => {
    jest.spyOn(agent, 'analyzeVideo').mockResolvedValueOnce({
      output: { summary: '' },
      engine: 'mock',
      durationMs: 1,
    } as never)
    const bad = analyses.seed(analysisRow())
    await expect(
      analysisProcessor.process(runJob({ analysisId: bad.id, attempt: 1 })),
    ).rejects.toThrow()
    expect(analyses.rows.get(bad.id)?.status).toBe(VideoAnalysisStatus.FAILED)

    extract.mockRejectedValueOnce(new Error('ffprobe 退出码 1'))
    const broken = analyses.seed(analysisRow())
    await expect(
      analysisProcessor.process(runJob({ analysisId: broken.id, attempt: 1 })),
    ).rejects.toThrow('ffprobe 退出码 1')
    expect(analyses.rows.get(broken.id)).toMatchObject({
      status: VideoAnalysisStatus.FAILED,
      error: 'ffprobe 退出码 1',
    })
    expect(reviewQueue.jobs).toHaveLength(0)
  })

  it('校验：bot 评分后回写评分表', async () => {
    const review = jest.spyOn(reviewer, 'review')
    const row = analyses.seed(analyzedRow())

    await expect(
      reviewProcessor.process(reviewJob({ analysisId: row.id, reviewAttempt: 1 })),
    ).resolves.toEqual({ id: row.id, skipped: false })

    expect(review).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `${row.id}-review-1`,
        subject: ScorecardSubject.VIDEO_ANALYSIS,
        dimensions: SCORECARD_DIMENSIONS[ScorecardSubject.VIDEO_ANALYSIS],
        timeoutMs: 4321,
        material: expect.stringContaining('3 张关键帧（时间点：0:01.0、0:04.2、0:08.0）'),
      }),
    )
    expect(analyses.rows.get(row.id)).toMatchObject({
      reviewStatus: BotReviewStatus.COMPLETED,
      reviewError: null,
    })
    expect(analyses.rows.get(row.id)?.reviewScorecard?.subject).toBe(
      ScorecardSubject.VIDEO_ANALYSIS,
    )
  })

  it('早期结果没有运镜与关键帧记录时也能校验', async () => {
    const review = jest.spyOn(reviewer, 'review')
    const { cameraWork: _cameraWork, aspects: _aspects, ...legacyResult } = RESULT
    const legacy = analyses.seed(analyzedRow({ result: legacyResult, frameTimes: null }))
    await expect(
      reviewProcessor.process(reviewJob({ analysisId: legacy.id, reviewAttempt: 1 })),
    ).resolves.toMatchObject({ skipped: false })
    const material = review.mock.calls[0]?.[0].material ?? ''
    expect(material).toContain('早期分析没有运镜维度')
    expect(material).toContain('2 张关键帧（时间点：0:02.5、0:07.5）')
  })

  it('bot 校验期间分析被重新提交时作废本次校验', async () => {
    const row = analyses.seed(analyzedRow())
    jest.spyOn(reviewer, 'review').mockImplementationOnce(async input => {
      const current = analyses.rows.get(row.id)
      if (current) {
        analyses.rows.set(row.id, {
          ...current,
          attempt: 2,
          status: VideoAnalysisStatus.ANALYZING,
        })
      }
      return new MockReviewerAdapter().review(input)
    })

    await expect(
      reviewProcessor.process(reviewJob({ analysisId: row.id, reviewAttempt: 1 })),
    ).resolves.toEqual({ id: row.id, skipped: true })
    expect(analyses.rows.get(row.id)).toMatchObject({
      reviewStatus: BotReviewStatus.FAILED,
      reviewError: '分析已重新提交，本次校验作废',
      reviewScorecard: null,
    })
  })

  it('校验次数已变化、校验已结束、分析正在重新执行或没有分析结果时跳过', async () => {
    const review = jest.spyOn(reviewer, 'review')
    const rows = [
      analyses.seed(analyzedRow({ reviewAttempt: 2 })),
      analyses.seed(analyzedRow({ status: VideoAnalysisStatus.ANALYZING, attempt: 2 })),
      analyses.seed(analyzedRow({ reviewStatus: BotReviewStatus.COMPLETED })),
      analyses.seed(analyzedRow({ result: null })),
    ]
    for (const row of rows) {
      await expect(
        reviewProcessor.process(reviewJob({ analysisId: row.id, reviewAttempt: 1 })),
      ).resolves.toEqual({ id: row.id, skipped: true })
    }
    expect(review).not.toHaveBeenCalled()
  })

  it('重试耗尽后把校验标记为 failed', async () => {
    const row = analyses.seed(analyzedRow({ reviewStatus: BotReviewStatus.RUNNING }))
    const data = { analysisId: row.id, reviewAttempt: 1 }
    await reviewProcessor.onFailed(reviewJob(data, 1), new Error('bot timeout'))
    expect(analyses.rows.get(row.id)?.reviewStatus).toBe(BotReviewStatus.RUNNING)
    await reviewProcessor.onFailed(reviewJob(data, 2), new Error('bot timeout'))
    expect(analyses.rows.get(row.id)).toMatchObject({
      reviewStatus: BotReviewStatus.FAILED,
      reviewError: 'bot timeout',
    })
  })
})
