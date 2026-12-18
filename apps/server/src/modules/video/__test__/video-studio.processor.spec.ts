/**
 * @file 视频工作室队列处理器测试
 * @description 验证脚本初审、定向改稿隔离、生成前版本复核、已有素材复用、合成去重和失败处理。
 */
import { Logger } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { UnrecoverableError } from 'bullmq'
import {
  BotReviewStatus,
  VideoGenerationStatus,
  VideoRenderSource,
  type VideoRevisionRequest,
} from '@knowframe/shared'
import { JobName } from '@enums/queue.enum'
import { MockAgentAdapter } from '@integrations/agent/adapters/mock.adapter'
import { MockReviewerAdapter } from '@integrations/reviewer/adapters/mock.adapter'
import { IntegrationError } from '@integrations/integration.error'
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import { sha256 } from '@utils/hash.util'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoRenderEntity } from '../entities/video-render.entity'
import { CLIP_COMPOSER } from '../compose/clip-composer'
import { MockClipComposer } from '../compose/mock-clip-composer'
import { VideoGenerationService } from '../studio/video-generation.service'
import { productionHash } from '../studio/production-review'
import { SCRIPT_JSON_SCHEMA } from '../studio/script-prompt'
import { VideoScriptReviewService } from '../studio/video-script-review.service'
import { VideoStudioJobService } from '../studio/video-studio-job.service'
import { VideoStudioProcessor } from '../studio/video-studio.processor'
import { VideoEvent, type VideoScriptSettledEvent } from '../video.events'
import { FakeQueue, fakeConfig, InMemoryRepository, PNG_BYTES } from './video-studio.fakes'
import { dramaOptions } from './video-drama.fixtures'

const ENTRY_ID = '11111111-1111-4111-8111-111111111111'

const generationRow = (
  overrides: Partial<VideoGenerationEntity>,
): Partial<VideoGenerationEntity> => ({
  status: VideoGenerationStatus.SCRIPTING,
  failedStage: null,
  error: null,
  inputText: '校园悬疑短剧\n每晚消失一个同学',
  imageKey: null,
  imageContentType: null,
  durationSec: 60,
  aspectRatio: '9:16',
  outputLanguage: 'zh-CN',
  characters: [{ name: '林小满', persona: '高二插班生', imageUrl: null }],
  title: null,
  imageDescription: null,
  script: null,
  shots: [],
  videoPrompt: null,
  negativePrompt: null,
  publishCopy: null,
  hashtags: [],
  creativeBasis: null,
  scriptEngine: null,
  renderEngine: null,
  renderId: 'old-render',
  attempt: 1,
  scriptReviewStatus: null,
  scriptReviewScorecard: null,
  scriptReviewError: null,
  scriptReviewAttempt: 0,
  scriptReviewUpdatedAt: null,
  ...overrides,
})

const rendering = (overrides: Partial<VideoGenerationEntity> = {}) => {
  const row = generationRow({
    status: VideoGenerationStatus.RENDERING,
    attempt: 2,
    title: '新品',
    script: '脚本',
    shots: [{ startSec: 0, endSec: 10, visual: 'v', caption: 'c' }],
    videoPrompt: 'prompt',
    renderId: null,
    productViewIds: { 林小满: ENTRY_ID },
    productViewsConfirmedIds: { 林小满: ENTRY_ID },
    ...overrides,
  })
  if (row.status === VideoGenerationStatus.RENDERING) {
    row.scriptReviewStatus = BotReviewStatus.COMPLETED
    row.scriptReviewScorecard = {
      productionHash: productionHash(row as VideoGenerationEntity, { references: [] }),
    } as VideoGenerationEntity['scriptReviewScorecard']
  }
  return row
}

const job = (
  name: string,
  data: {
    generationId: string
    attempt: number
    revisionNote?: string
    revision?: VideoRevisionRequest
    operation?: 'clips' | 'compose'
  },
) =>
  ({
    name,
    id: `${data.generationId}-${name}-${data.attempt}`,
    data: { ...data },
  }) as never

describe('VideoStudioProcessor', () => {
  let generations: InMemoryRepository<VideoGenerationEntity>
  let renders: InMemoryRepository<VideoRenderEntity>
  let agent: MockAgentAdapter
  let composer: MockClipComposer
  let clipJobs: { generate: jest.Mock; loadForEdit: jest.Mock }
  let storage: MockStorageAdapter
  let reviewQueue: FakeQueue
  let processor: VideoStudioProcessor
  let events: EventEmitter2
  let settled: VideoScriptSettledEvent[]
  let productViews: {
    generate: jest.Mock
    confirmedCharacterViews: jest.Mock
  }
  let referenceImages: { loadForRender: jest.Mock }

  const createProcessor = (): VideoStudioProcessor => {
    const scriptReview = new VideoScriptReviewService(
      generations as never,
      reviewQueue as never,
      new MockReviewerAdapter(),
      fakeConfig({}),
      new FakeQueue() as never,
      events,
      referenceImages as never,
      { describe: jest.fn() } as never,
    )
    const jobService = new VideoStudioJobService(
      generations as never,
      renders as never,
      agent,
      composer,
      storage,
      fakeConfig({}),
      scriptReview,
      events,
      clipJobs as never,
      productViews as never,
      referenceImages as never,
      { succeededShotReferences: jest.fn() } as never,
    )
    return new VideoStudioProcessor(jobService)
  }

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    jest.spyOn(Logger.prototype, 'error').mockImplementation()
    generations = new InMemoryRepository<VideoGenerationEntity>()
    renders = new InMemoryRepository<VideoRenderEntity>()
    agent = new MockAgentAdapter()
    composer = new MockClipComposer()
    clipJobs = {
      loadForEdit: jest.fn(),
      generate: jest.fn(async () => [
        { shotIndex: 0, video: Buffer.from('clip-0'), hasAudio: false },
      ]),
    }
    storage = new MockStorageAdapter()
    reviewQueue = new FakeQueue()
    settled = []
    productViews = {
      generate: jest.fn(),
      confirmedCharacterViews: jest.fn(async () => ({
        林小满: {
          key: 'lin-view.png',
          sha256: sha256(PNG_BYTES),
          extension: 'png',
        },
      })),
    }
    referenceImages = {
      loadForRender: jest.fn(async () => ({ firstFrame: undefined, references: [] })),
    }
    await storage.put({ key: 'lin-view.png', body: PNG_BYTES, contentType: 'image/png' })
    events = new EventEmitter2()
    events.on(VideoEvent.SCRIPT_SETTLED, (event: VideoScriptSettledEvent) => settled.push(event))
    processor = createProcessor()
  })

  afterEach(() => jest.restoreAllMocks())

  describe('脚本', () => {
    it('调用 Agent 写脚本，规整后写回并清空旧成片', async () => {
      const draft = jest.spyOn(agent, 'draftVideoScript')
      const row = generations.seed(generationRow({}))
      const data = { generationId: row.id, attempt: 1 }

      await expect(processor.process(job(JobName.STUDIO_SCRIPT, data))).resolves.toEqual({
        generationId: row.id,
        skipped: false,
      })

      expect(draft).toHaveBeenCalledWith(
        expect.objectContaining({
          idempotencyKey: `${row.id}-${JobName.STUDIO_SCRIPT}-1`,
          outputSchema: SCRIPT_JSON_SCHEMA,
          timeoutMs: 1234,
          image: undefined,
        }),
      )
      const saved = generations.rows.get(row.id)
      expect(saved).toMatchObject({
        status: VideoGenerationStatus.SCRIPTED,
        scriptEngine: 'mock',
        renderId: null,
        error: null,
      })
      expect(saved?.title).toMatch(/^模拟脚本 /)
      expect(saved?.shots.at(0)?.startSec).toBe(0)
      expect(saved?.shots.at(-1)?.endSec).toBe(60)
      // Agent 草稿中的角色与镜头三字段（场景/出场/台词）经规整后完整落库，驱动角色设定图与逐镜头 r2v 参考图
      expect(saved?.characters).toEqual([
        { name: '林小满', persona: '高二插班生，好奇心重，主角', imageUrl: null },
        { name: '陈默', persona: '物理老师，沉稳，知情人', imageUrl: null },
      ])
      expect(saved?.shots.at(0)).toMatchObject({
        scene: '教室走廊，傍晚',
        characterNames: ['林小满'],
        dialogue: expect.stringContaining('晚自习'),
      })
      expect(saved?.shots.at(-1)?.characterNames).toBeUndefined()
    })

    it('关闭字幕的任务在脚本提示词中要求画面自明、字幕只作参考', async () => {
      const draft = jest.spyOn(agent, 'draftVideoScript')
      const row = generations.seed(generationRow({ captionsEnabled: false }))
      await processor.process(job(JobName.STUDIO_SCRIPT, { generationId: row.id, attempt: 1 }))
      expect(draft.mock.calls[0]?.[0].prompt).toContain('成片不烧录字幕')
      const other = generations.seed(generationRow({}))
      await processor.process(job(JobName.STUDIO_SCRIPT, { generationId: other.id, attempt: 1 }))
      expect(draft.mock.calls[1]?.[0].prompt).not.toContain('成片不烧录字幕')
    })

    it('脚本成功后提交 bot 校验，不自动生成角色设定图', async () => {
      const row = generations.seed(generationRow({}))
      await processor.process(job(JobName.STUDIO_SCRIPT, { generationId: row.id, attempt: 1 }))

      expect(reviewQueue.add).toHaveBeenCalledWith(
        JobName.STUDIO_SCRIPT_REVIEW,
        { generationId: row.id, reviewAttempt: 1 },
        expect.objectContaining({ jobId: `${row.id}-script-review-1` }),
      )
      expect(productViews.generate).not.toHaveBeenCalled()
    })

    it('短剧任务把剧情配置注入提示词，自由创作不注入', async () => {
      const draft = jest.spyOn(agent, 'draftVideoScript')
      const drama = dramaOptions({ genreId: 'suspense_twist' })
      const row = generations.seed(generationRow({ dramaOptions: drama }))
      await processor.process(job(JobName.STUDIO_SCRIPT, { generationId: row.id, attempt: 1 }))

      const prompt = draft.mock.calls[0]?.[0].prompt ?? ''
      expect(prompt).toContain('<短剧题材>')
      expect(prompt).toContain('剧情自洽红线')
      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.SCRIPTED)

      const free = generations.seed(generationRow({}))
      await processor.process(job(JobName.STUDIO_SCRIPT, { generationId: free.id, attempt: 1 }))
      expect(draft.mock.calls[1]?.[0].prompt).not.toContain('<短剧题材>')
    })

    it('有参考图片时把图片交给 Agent，带修改意见时附上一版脚本', async () => {
      const draft = jest.spyOn(agent, 'draftVideoScript')
      await storage.put({ key: 'img.png', body: PNG_BYTES, contentType: 'image/png' })
      const row = generations.seed(generationRow({ imageKey: 'img.png', script: '旧脚本' }))

      await processor.process(
        job(JobName.STUDIO_SCRIPT, { generationId: row.id, attempt: 1, revisionNote: '更快' }),
      )

      const call = draft.mock.calls[0]?.[0]
      expect(call?.image).toEqual({ bytes: PNG_BYTES, extension: 'png' })
      expect(call?.prompt).toContain('已附上一张参考图片')
      expect(call?.prompt).toContain('旧脚本')
      expect(call?.prompt).toContain('更快')
    })

    it('attempt 或状态与任务数据不一致时跳过过期任务', async () => {
      const draft = jest.spyOn(agent, 'draftVideoScript')
      const row = generations.seed(generationRow({ attempt: 2 }))
      await expect(
        processor.process(job(JobName.STUDIO_SCRIPT, { generationId: row.id, attempt: 1 })),
      ).resolves.toEqual({ generationId: row.id, skipped: true })
      expect(draft).not.toHaveBeenCalled()
      expect(reviewQueue.add).not.toHaveBeenCalled()
      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.SCRIPTING)
    })

    it('Agent 失败时标记 failed/script 并抛出错误', async () => {
      jest.spyOn(agent, 'draftVideoScript').mockRejectedValue(new Error('agent timeout'))
      const row = generations.seed(generationRow({}))
      await expect(
        processor.process(job(JobName.STUDIO_SCRIPT, { generationId: row.id, attempt: 1 })),
      ).rejects.toThrow('agent timeout')
      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.FAILED,
        failedStage: 'script',
        error: 'agent timeout',
      })
      expect(settled).toEqual([{ generationId: row.id, error: 'agent timeout' }])
    })

    it('Agent 返回不可用的草稿时同样标记失败；不可重试的外部错误转为 UnrecoverableError', async () => {
      const draft = jest.spyOn(agent, 'draftVideoScript')
      draft.mockResolvedValueOnce({ draft: { title: 't' }, engine: 'mock', durationMs: 0 })
      const row = generations.seed(generationRow({}))
      await expect(
        processor.process(job(JobName.STUDIO_SCRIPT, { generationId: row.id, attempt: 1 })),
      ).rejects.toThrow('脚本结果缺少 script')
      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.FAILED)

      draft.mockRejectedValueOnce(new IntegrationError('agent', 'bad request', false))
      const other = generations.seed(generationRow({}))
      await expect(
        processor.process(job(JobName.STUDIO_SCRIPT, { generationId: other.id, attempt: 1 })),
      ).rejects.toBeInstanceOf(UnrecoverableError)
    })
  })

  describe('按审核建议定向优化', () => {
    const original = [
      { startSec: 0, endSec: 4, visual: '产品全貌', caption: '开场' },
      { startSec: 4, endSec: 10, visual: '快速环绕', caption: '现有字幕' },
    ]
    const reviewedAt = '2026-12-12T17:02:11.023Z'
    const selected = (target: VideoRevisionRequest['target']): VideoRevisionRequest => ({
      target,
      shotNumbers: [2],
      revisionNote: '只改第二镜',
      reviewedAt,
      attempt: 1,
    })
    function setup(): VideoGenerationEntity {
      return generations.seed(
        generationRow({
          attempt: 2,
          title: '测试',
          script: '保留剧本',
          shots: original,
          videoPrompt: 'Original prompt',
          publishCopy: '原文案',
          edit: {
            clipIds: [ENTRY_ID],
            captionsEnabled: true,
            keepAudio: true,
            captions: [{ startSec: 2, endSec: 8, caption: '人工校正字幕' }],
          },
          scriptReviewStatus: BotReviewStatus.COMPLETED,
          scriptReviewScorecard: {
            subject: 'video-script',
            score: 68,
            verdict: 'revise',
            summary: '补充细节',
            dimensions: [{ key: 'camera', label: '运镜', score: 6, comment: '速度太快' }],
            issues: [{ type: '运镜', severity: 'medium', description: '减速', ref: 'S2' }],
            reviewer: { id: 'bot', label: 'bot' },
            reviewedAt,
            productionHash: 'old',
          },
        }),
      )
    }

    it.each(['script', 'camera'] as const)(
      '只执行一次 %s 优化，保留成片、剪辑和建议，不触发其他任务',
      async target => {
        const row = setup()
        const draft = jest.spyOn(agent, 'draftVideoScript')
        const data = { generationId: row.id, attempt: 2, revision: selected(target) }
        await processor.process(job(JobName.STUDIO_SCRIPT, data))
        await expect(processor.process(job(JobName.STUDIO_SCRIPT, data))).resolves.toMatchObject({
          skipped: true,
        })
        expect(draft).toHaveBeenCalledTimes(1)
        expect(row.shots[0]).toEqual(original[0])
        const shot = row.shots[1]!
        const changed = target === 'script' ? 'caption' : 'visual'
        expect(shot[changed]).not.toBe(original[1]![changed])
        expect(shot).toEqual({ ...original[1], [changed]: shot[changed] })
        expect(row).toMatchObject({
          status: 'scripted',
          renderId: 'old-render',
          edit: { captions: [{ caption: '人工校正字幕' }] },
          scriptReviewScorecard: { revisedTarget: target, reviewedAt, issues: [{ ref: 'S2' }] },
        })
        expect(row.scriptReviewScorecard).not.toHaveProperty('productionHash')
        expect(productViews.generate).not.toHaveBeenCalled()
        expect(clipJobs.generate).not.toHaveBeenCalled()
        expect(settled).toEqual([])
        expect(reviewQueue.jobs).toHaveLength(0)
        expect(renders.rows.size).toBe(0)
      },
    )

    it('优化结果跨范围时保留原稿和原建议，不自动降级为整稿重写', async () => {
      const row = setup()
      jest.spyOn(agent, 'draftVideoScript').mockResolvedValueOnce({
        draft: { script: '不应覆盖', visuals: { S1: '未选镜头' } },
        engine: 'mock',
        durationMs: 0,
      })
      const data = { generationId: row.id, attempt: 2, revision: selected('camera') }
      await expect(processor.process(job(JobName.STUDIO_SCRIPT, data))).rejects.toThrow('保留原稿')
      expect(row).toMatchObject({
        status: 'failed',
        script: '保留剧本',
        shots: original,
        renderId: 'old-render',
        scriptReviewScorecard: { productionHash: 'old', reviewedAt },
      })
      expect(clipJobs.generate).not.toHaveBeenCalled()
      expect(settled).toEqual([])
    })
  })

  describe('渲染', () => {
    it('审核后在排队期间更换参考图不再被拦截，worker 直接生成镜头', async () => {
      const row = generations.seed(rendering())
      referenceImages.loadForRender.mockResolvedValueOnce({
        references: [{ key: 'replacement.png', extension: 'png', sha256: sha256(PNG_BYTES) }],
      })
      clipJobs.generate.mockResolvedValueOnce([
        { shotIndex: 0, clipId: 'clip-1', video: Buffer.from('clip'), hasAudio: false },
      ])
      await processor.process(
        job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2, operation: 'clips' }),
      )
      expect(clipJobs.generate).toHaveBeenCalled()
      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.CLIPS_READY,
      })
      expect(renders.rows.size).toBe(0)
    })

    it('镜头生成完成后保存待剪辑快照，不执行合成', async () => {
      const row = generations.seed(rendering({ clipAudio: true, captionsEnabled: true }))
      const compose = jest.spyOn(composer, 'compose')
      clipJobs.generate.mockResolvedValueOnce([
        { shotIndex: 0, clipId: 'clip-1', video: Buffer.from('clip'), hasAudio: true },
      ])
      await processor.process(
        job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2, operation: 'clips' }),
      )
      expect(compose).not.toHaveBeenCalled()
      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.CLIPS_READY,
        edit: {
          clipIds: ['clip-1'],
          keepAudio: true,
          captions: [{ startSec: 0, endSec: 10, caption: 'c' }],
        },
      })
      expect(renders.rows.size).toBe(0)
    })
    it('重做同一时间轴的镜头时保留已编辑的字幕', async () => {
      const edit = {
        clipIds: ['old'],
        keepAudio: false,
        captionsEnabled: false,
        captions: [{ startSec: 1, endSec: 5, caption: '已编辑' }],
      }
      const row = generations.seed(rendering({ edit }))
      clipJobs.generate.mockResolvedValueOnce([
        { shotIndex: 0, clipId: 'new', video: Buffer.from('clip'), hasAudio: true },
      ])
      await processor.process(
        job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2, operation: 'clips' }),
      )
      expect(generations.rows.get(row.id)?.edit).toEqual({ ...edit, clipIds: ['new'] })
    })
    it('合成只加载指定版本，使用独立字幕，不调用镜头生成', async () => {
      const edit = {
        clipIds: ['clip-1'],
        keepAudio: false,
        captionsEnabled: true,
        captions: [{ startSec: 1, endSec: 2, caption: '独立字幕' }],
      }
      const row = generations.seed(
        rendering({ status: VideoGenerationStatus.COMPOSING, edit, clipAudio: true }),
      )
      const compose = jest.spyOn(composer, 'compose')
      clipJobs.loadForEdit.mockResolvedValueOnce([
        { shotIndex: 0, video: Buffer.from('clip'), hasAudio: true },
      ])
      await processor.process(
        job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2, operation: 'compose' }),
      )
      expect(clipJobs.generate).not.toHaveBeenCalled()
      expect(productViews.confirmedCharacterViews).not.toHaveBeenCalled()
      expect(compose).toHaveBeenCalledWith(
        expect.objectContaining({ captions: edit.captions, audio: false, burnCaptions: true }),
      )
      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.RENDERED)
    })
    it('合成读取失败时保留剪辑记录且不触发生成', async () => {
      const edit = { clipIds: ['clip-1'], keepAudio: false, captionsEnabled: false, captions: [] }
      const row = generations.seed(rendering({ status: VideoGenerationStatus.COMPOSING, edit }))
      clipJobs.loadForEdit.mockRejectedValueOnce(new Error('缺少素材'))
      await expect(
        processor.process(
          job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2, operation: 'compose' }),
        ),
      ).rejects.toThrow('缺少素材')
      expect(clipJobs.generate).not.toHaveBeenCalled()
      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.FAILED,
        edit,
      })
    })
    it('兼容旧任务先生成镜头再合成：按角色设定图与参考图生成素材，交给合成器，登记成片并写回', async () => {
      const compose = jest.spyOn(composer, 'compose')
      const row = generations.seed(rendering())

      const result = await processor.process(
        job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2 }),
      )

      expect(clipJobs.generate).toHaveBeenCalledWith(expect.objectContaining({ id: row.id }), {
        characterViews: {
          林小满: expect.objectContaining({ key: 'lin-view.png' }),
        },
        references: [],
        firstFrame: undefined,
      })
      expect(compose).toHaveBeenCalledWith({
        clips: [{ shotIndex: 0, video: Buffer.from('clip-0'), hasAudio: false }],
        jobKey: `${row.id}-${JobName.STUDIO_RENDER}-2`,
        title: '新品',
        durationSec: 60,
        aspectRatio: '9:16',
        shots: [{ startSec: 0, endSec: 10, visual: 'v', caption: 'c' }],
        audio: false,
        burnCaptions: true,
      })
      const [saved] = [...renders.rows.values()]
      const key = `video-studio/renders/${row.id}/attempt-2.mp4`
      expect(saved).toMatchObject({
        source: VideoRenderSource.GENERATED,
        generationId: row.id,
        title: '新品',
        topic: '校园悬疑短剧 每晚消失一个同学',
        storageKey: key,
        contentType: 'video/mp4',
        width: 720,
        height: 1280,
        renderEngine: 'mock',
      })
      const stored = await storage.get(key)
      expect(stored).not.toBeNull()
      expect(saved?.sha256).toBe(sha256(stored ?? Buffer.alloc(0)))
      expect(saved?.bytes).toBe(stored?.length)
      expect(result).toEqual({ generationId: row.id, skipped: false, renderId: saved?.id })
      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.RENDERED,
        renderId: saved?.id,
        renderEngine: 'mock',
      })
    })

    it('开启原生声音时合成保留素材原声', async () => {
      clipJobs.generate.mockResolvedValueOnce([
        { shotIndex: 0, video: Buffer.from('clip-a'), hasAudio: true },
      ])
      const compose = jest.spyOn(composer, 'compose')
      const row = generations.seed(rendering({ clipAudio: true }))
      await processor.process(job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2 }))
      expect(compose).toHaveBeenCalledWith(
        expect.objectContaining({
          audio: true,
          clips: [{ shotIndex: 0, video: Buffer.from('clip-a'), hasAudio: true }],
        }),
      )
      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.RENDERED)
    })

    it('关闭字幕时合成不烧录字幕', async () => {
      const compose = jest.spyOn(composer, 'compose')
      const row = generations.seed(rendering({ captionsEnabled: false }))
      await processor.process(job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2 }))
      expect(compose).toHaveBeenCalledWith(expect.objectContaining({ burnCaptions: false }))
      expect(generations.rows.get(row.id)?.status).toBe(VideoGenerationStatus.RENDERED)
    })

    const renderMockClip = (): ReturnType<typeof composer.compose> =>
      composer.compose({
        clips: [{ shotIndex: 0, video: Buffer.from('clip-0'), hasAudio: false }],
        jobKey: 'x',
        title: '新品',
        durationSec: 60,
        aspectRatio: '9:16',
        shots: [{ startSec: 0, endSec: 10, visual: 'v', caption: 'c' }],
        audio: false,
        burnCaptions: true,
      })

    it('同一生成任务已有相同内容的成片时复用，不重复写入存储', async () => {
      const row = generations.seed(rendering())
      const clip = await renderMockClip()
      const existing = renders.seed({
        source: VideoRenderSource.GENERATED,
        generationId: row.id,
        sha256: sha256(clip.video),
        storageKey: 'existing.mp4',
      })
      const put = jest.spyOn(storage, 'put')

      await processor.process(job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2 }))

      expect(renders.rows.size).toBe(1)
      expect(put).not.toHaveBeenCalled()
      expect(generations.rows.get(row.id)?.renderId).toBe(existing.id)
    })

    it('其他生成任务或上传的成片内容相同时不复用，各自登记', async () => {
      const row = generations.seed(rendering())
      const clip = await renderMockClip()
      const digest = sha256(clip.video)
      const other = renders.seed({
        source: VideoRenderSource.GENERATED,
        generationId: '00000000-0000-4000-8000-000000000099',
        sha256: digest,
        storageKey: 'other.mp4',
      })
      const uploaded = renders.seed({
        source: VideoRenderSource.UPLOADED,
        generationId: null,
        sha256: digest,
        storageKey: 'uploaded.mp4',
      })

      await processor.process(job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2 }))

      expect(renders.rows.size).toBe(3)
      const renderId = generations.rows.get(row.id)?.renderId
      expect(renderId).not.toBe(other.id)
      expect(renderId).not.toBe(uploaded.id)
      expect(renders.rows.get(renderId ?? '')).toMatchObject({
        generationId: row.id,
        sha256: digest,
      })
    })

    it('合成器失败时标记 failed/video 并抛出错误', async () => {
      jest.spyOn(composer, 'compose').mockRejectedValue(new Error('ffmpeg exited with 1'))
      const row = generations.seed(rendering())
      await expect(
        processor.process(job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2 })),
      ).rejects.toThrow('ffmpeg exited with 1')
      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.FAILED,
        failedStage: 'video',
        error: 'ffmpeg exited with 1',
      })
      expect(renders.rows.size).toBe(0)
      expect(settled).toEqual([])
    })

    it('镜头生成失败时不合成，标记 failed/video', async () => {
      clipJobs.generate.mockRejectedValueOnce(new Error('镜头生成未成功'))
      const compose = jest.spyOn(composer, 'compose')
      const row = generations.seed(rendering())
      await expect(
        processor.process(job(JobName.STUDIO_RENDER, { generationId: row.id, attempt: 2 })),
      ).rejects.toThrow('镜头生成未成功')
      expect(compose).not.toHaveBeenCalled()
      expect(generations.rows.get(row.id)).toMatchObject({
        status: VideoGenerationStatus.FAILED,
        failedStage: 'video',
      })
      expect(renders.rows.size).toBe(0)
    })
  })

  it('渲染执行服务与生成任务服务注入镜头合成器', () => {
    for (const service of [VideoStudioJobService, VideoGenerationService]) {
      const tokens = (
        (Reflect.getMetadata('self:paramtypes', service) ?? []) as { param: unknown }[]
      ).map(item => item.param)
      expect(tokens).toContain(CLIP_COMPOSER)
    }
  })

  it('未知任务名直接失败且不重试', async () => {
    await expect(
      processor.process(job('unknown', { generationId: 'g', attempt: 1 })),
    ).rejects.toBeInstanceOf(UnrecoverableError)
  })
})
