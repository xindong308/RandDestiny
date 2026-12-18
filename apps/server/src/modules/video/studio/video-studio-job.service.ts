/**
 * @file 视频工作室任务执行服务
 * @description 执行脚本、镜头与剪辑任务。定向优化只合并选中的文本并保留旧建议，生成前复核审核版本与实际图片。
 */
import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  ScorecardSchema,
  VideoClipSplitMode,
  VideoGenerationStatus,
  VideoRenderSource,
  type VideoRevisionRequest,
} from '@knowframe/shared'
import type { Env } from '@configs/env.config'
import { AGENT_PORT, type AgentPort } from '@integrations/agent/agent.port'
import type { ImageAsset } from '@integrations/integration.types'
import { STORAGE_PORT, type StoragePort } from '@integrations/storage/storage.port'
import { isUniqueViolation } from '@utils/db-error.util'
import { sha256 } from '@utils/hash.util'
import { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoClipJobService } from '../clips/video-clip-job.service'
import { VideoRenderEntity } from '../entities/video-render.entity'
import { BusinessException } from '@exceptions/business.exception'
import { type ComposeClip, CLIP_COMPOSER, type ClipComposer } from '../compose/clip-composer'
import { ReferenceImageService } from '../references/reference-image.service'
import { ShotReferenceService } from '../clips/shot-reference.service'
import { VideoEvent, type VideoScriptSettledEvent } from '../video.events'
import { ProductViewService } from '../views/product-view.service'
import { sniffImage } from './media.util'
import { normalizeScriptDraft, UNTITLED_VIDEO } from './script-normalize'
import { buildScriptPrompt, SCRIPT_JSON_SCHEMA } from './script-prompt'
import { requireRevisionReview } from './production-review'
import { applyTargetedRevision, buildTargetedRevision } from './targeted-revision'
import {
  RENDER_OPERATION,
  STEP_FAILED_STAGE,
  STEP_RUNNING_STATUS,
  STUDIO_STEP,
  type StudioJobResult,
  type StudioRenderJobData,
  type StudioScriptJobData,
  type StudioStep,
  toErrorMessage,
} from './video-studio.jobs'
import { VideoScriptReviewService } from './video-script-review.service'

const TOPIC_MAX_LENGTH = 40
const IMAGE_TOPIC = '图片生成'

@Injectable()
export class VideoStudioJobService {
  private readonly logger = new Logger(VideoStudioJobService.name)
  private readonly scriptTimeoutMs: number

  constructor(
    @InjectRepository(VideoGenerationEntity)
    private readonly generationRepository: Repository<VideoGenerationEntity>,
    @InjectRepository(VideoRenderEntity)
    private readonly renderRepository: Repository<VideoRenderEntity>,
    @Inject(AGENT_PORT) private readonly agent: AgentPort,
    @Inject(CLIP_COMPOSER) private readonly composer: ClipComposer,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    config: ConfigService<Env, true>,
    private readonly scriptReview: VideoScriptReviewService,
    private readonly events: EventEmitter2,
    private readonly clipJobs: VideoClipJobService,
    private readonly productViews: ProductViewService,
    private readonly referenceImages: ReferenceImageService,
    private readonly shotReferences: ShotReferenceService,
  ) {
    this.scriptTimeoutMs = config.get('VIDEO_SCRIPT_TIMEOUT_MS', { infer: true })
  }

  async runScript(data: StudioScriptJobData, jobId: string): Promise<StudioJobResult> {
    const generation = await this.loadCurrent(STUDIO_STEP.SCRIPT, data.generationId, data.attempt)
    if (!generation) return { generationId: data.generationId, skipped: true }

    try {
      if (data.revision) return await this.runRevision(generation, data.revision, jobId)
      const image = await this.loadImage(generation)
      const prompt = buildScriptPrompt({
        inputText: generation.inputText,
        userScript: generation.userScript,
        hasImage: Boolean(image),
        durationSec: generation.durationSec,
        aspectRatio: generation.aspectRatio,
        outputLanguage: generation.outputLanguage,
        visualStyle: generation.visualStyle,
        clipAudio: generation.clipAudio ?? false,
        captionsEnabled: generation.captionsEnabled ?? true,
        revisionNote: data.revisionNote,
        previousScript: generation.script
          ? [
              generation.script,
              ...generation.shots.map(
                (shot, i) =>
                  `[S${i + 1}] ${shot.startSec}–${shot.endSec}s 画面：${shot.visual}；字幕：${shot.caption}`,
              ),
              `画面提示词：${generation.videoPrompt ?? ''}`,
              `负面提示词：${generation.negativePrompt ?? ''}`,
            ].join('\n')
          : undefined,
        drama: generation.dramaOptions ?? null,
        characters: generation.characters ?? [],
      })
      const result = await this.agent.draftVideoScript({
        idempotencyKey: jobId,
        prompt,
        outputSchema: SCRIPT_JSON_SCHEMA,
        image,
        timeoutMs: this.scriptTimeoutMs,
      })
      const draft = normalizeScriptDraft(result.draft, generation.durationSec)
      // 旧成片仍在成片列表中，旧审核不能用于新脚本。
      const update = await this.generationRepository.update(
        { id: generation.id, status: VideoGenerationStatus.SCRIPTING, attempt: data.attempt },
        {
          status: VideoGenerationStatus.SCRIPTED,
          ...draft,
          scriptReviewScorecard: null,
          scriptReviewStatus: null,
          scriptReviewError: null,
          edit: null,
          scriptEngine: result.engine,
          renderId: null,
          error: null,
          failedStage: null,
        },
      )
      this.logger.log({
        msg: '脚本生成完成',
        generationId: generation.id,
        attempt: data.attempt,
        engine: result.engine,
        durationMs: result.durationMs,
        genreId: generation.dramaOptions?.genreId ?? null,
        applied: Boolean(update.affected),
      })
      if (update.affected) await this.scriptReview.submitQuietly(generation.id)
      return { generationId: generation.id, skipped: false }
    } catch (error) {
      await this.markFailed(STUDIO_STEP.SCRIPT, generation.id, data.attempt, error, !data.revision)
      throw error
    }
  }

  private async runRevision(
    generation: VideoGenerationEntity,
    revision: VideoRevisionRequest,
    jobId: string,
  ): Promise<StudioJobResult> {
    const { id, attempt, scriptReviewAttempt } = generation
    if (revision.attempt + 1 !== attempt)
      throw BusinessException.invalidState('定向优化对应的草稿已过期')
    const review = requireRevisionReview(generation, revision)
    const result = await this.agent.draftVideoScript({
      ...buildTargetedRevision(generation, revision),
      idempotencyKey: jobId,
      image: await this.loadImage(generation),
      timeoutMs: this.scriptTimeoutMs,
    })
    const patch = applyTargetedRevision(generation, revision, result.draft)
    // 旧建议可接着处理，旧审核凭据不能放行新稿。独立剪辑轨与已生成的成片不随改稿覆盖。
    const update = await this.generationRepository.update(
      { id, status: VideoGenerationStatus.SCRIPTING, attempt, scriptReviewAttempt },
      {
        ...patch,
        scriptReviewScorecard: { ...ScorecardSchema.parse(review), revisedTarget: revision.target },
        status: VideoGenerationStatus.SCRIPTED,
        error: null,
        failedStage: null,
      },
    )
    this.logger.log({
      msg: '定向优化完成',
      generationId: id,
      attempt,
      target: revision.target,
      shotNumbers: revision.shotNumbers,
      applied: Boolean(update.affected),
    })
    return { generationId: id, skipped: !update.affected }
  }

  private async generateClips(generation: VideoGenerationEntity): Promise<ComposeClip[]> {
    const characterViews = await this.productViews.confirmedCharacterViews(generation)
    const { firstFrame, references } = await this.referenceImages.loadForRender(generation)
    const perShot =
      (generation.clipSplitMode ?? VideoClipSplitMode.PER_SHOT) === VideoClipSplitMode.PER_SHOT
    const shotReferences = perShot
      ? await this.shotReferences.succeededShotReferences(generation)
      : undefined
    return this.clipJobs.generate(generation, {
      characterViews,
      references,
      firstFrame,
      ...(shotReferences ? { shotReferences } : {}),
    })
  }

  async runRender(data: StudioRenderJobData, jobId: string): Promise<StudioJobResult> {
    const step =
      data.operation === RENDER_OPERATION.COMPOSE ? STUDIO_STEP.COMPOSE : STUDIO_STEP.RENDER
    const generation = await this.loadCurrent(step, data.generationId, data.attempt)
    if (!generation) return { generationId: data.generationId, skipped: true }

    try {
      if (!generation.script || !generation.videoPrompt)
        throw new Error('生成任务缺少脚本或视频提示词')
      const title = generation.title ?? UNTITLED_VIDEO
      const edit = step === STUDIO_STEP.COMPOSE ? generation.edit : null
      const clips =
        step === STUDIO_STEP.COMPOSE
          ? await this.clipJobs.loadForEdit(generation)
          : await this.generateClips(generation)
      if (data.operation === RENDER_OPERATION.CLIPS) {
        const clipIds = clips.map(clip => {
          if (!clip.clipId) throw BusinessException.invalidState('生成结果缺少镜头编号')
          return clip.clipId
        })
        const update = await this.generationRepository.update(
          { id: generation.id, status: STEP_RUNNING_STATUS[step], attempt: data.attempt },
          {
            status: VideoGenerationStatus.CLIPS_READY,
            edit: {
              clipIds,
              keepAudio: generation.edit?.keepAudio ?? generation.clipAudio ?? false,
              captionsEnabled:
                generation.edit?.captionsEnabled ?? generation.captionsEnabled ?? true,
              captions:
                generation.edit?.captions ??
                generation.shots.map(({ startSec, endSec, caption }) => ({
                  startSec,
                  endSec,
                  caption,
                })),
            },
          },
        )
        return { generationId: generation.id, skipped: !update.affected }
      }
      const clip = await this.composer.compose({
        ...(edit && { captions: edit.captions }),
        clips,
        jobKey: jobId,
        title,
        durationSec: generation.durationSec,
        aspectRatio: generation.aspectRatio,
        shots: generation.shots,
        audio: edit?.keepAudio ?? generation.clipAudio ?? false,
        burnCaptions: edit?.captionsEnabled ?? generation.captionsEnabled ?? true,
      })
      const render = await this.registerRender(generation, data.attempt, title, clip)
      const update = await this.generationRepository.update(
        { id: generation.id, status: STEP_RUNNING_STATUS[step], attempt: data.attempt },
        {
          status: VideoGenerationStatus.RENDERED,
          renderId: render.id,
          renderEngine: clip.engine,
          error: null,
          failedStage: null,
        },
      )
      this.logger.log({
        msg: '视频渲染完成',
        generationId: generation.id,
        attempt: data.attempt,
        renderId: render.id,
        engine: clip.engine,
        audio: edit?.keepAudio ?? generation.clipAudio ?? false,
        burnCaptions: edit?.captionsEnabled ?? generation.captionsEnabled ?? true,
        clips: clips.length,
        durationMs: clip.durationMs,
        applied: Boolean(update.affected),
      })
      return { generationId: generation.id, skipped: false, renderId: render.id }
    } catch (error) {
      await this.markFailed(step, generation.id, data.attempt, error)
      throw error
    }
  }

  /** 生成任务已被重新提交（attempt 变化）或已离开执行中状态时，返回 undefined 表示任务过期 */
  private async loadCurrent(
    step: StudioStep,
    generationId: string,
    attempt: number,
  ): Promise<VideoGenerationEntity | undefined> {
    const generation = await this.generationRepository.findOne({ where: { id: generationId } })
    if (generation?.status === STEP_RUNNING_STATUS[step] && generation.attempt === attempt) {
      return generation
    }
    this.logger.warn({
      msg: '跳过过期的视频工作室任务',
      generationId,
      step,
      attempt,
      currentAttempt: generation?.attempt,
      currentStatus: generation?.status,
    })
    return undefined
  }

  private async loadImage(generation: VideoGenerationEntity): Promise<ImageAsset | undefined> {
    if (!generation.imageKey) return undefined
    const bytes = await this.storage.get(generation.imageKey)
    if (!bytes) throw new Error(`参考图片不存在：${generation.imageKey}`)
    const sniffed = sniffImage(bytes)
    if (!sniffed) throw new Error('参考图片格式无法识别')
    return { bytes, extension: sniffed.extension }
  }

  /** 同一生成任务内相同内容的成片只登记一次：已存在时复用，并发插入撞上唯一约束时读取已存在的行；不同任务互不复用 */
  private async registerRender(
    generation: VideoGenerationEntity,
    attempt: number,
    title: string,
    clip: { video: Buffer; contentType: string; width: number; height: number; engine: string },
  ): Promise<VideoRenderEntity> {
    const digest = sha256(clip.video)
    const sameContent = {
      source: VideoRenderSource.GENERATED,
      generationId: generation.id,
      sha256: digest,
    }
    const existing = await this.renderRepository.findOne({ where: sameContent })
    if (existing) return existing

    const storageKey = `video-studio/renders/${generation.id}/attempt-${attempt}.mp4`
    await this.storage.put({ key: storageKey, body: clip.video, contentType: clip.contentType })
    const render = this.renderRepository.create({
      source: VideoRenderSource.GENERATED,
      generationId: generation.id,
      title,
      topic: generation.inputText
        ? generation.inputText.replace(/\s+/g, ' ').trim().slice(0, TOPIC_MAX_LENGTH)
        : IMAGE_TOPIC,
      storageKey,
      contentType: clip.contentType,
      bytes: clip.video.length,
      sha256: digest,
      width: clip.width,
      height: clip.height,
      renderEngine: clip.engine,
    })
    try {
      return await this.renderRepository.save(render)
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      const raced = await this.renderRepository.findOne({ where: sameContent })
      if (!raced) throw error
      return raced
    }
  }

  private async markFailed(
    step: StudioStep,
    generationId: string,
    attempt: number,
    error: unknown,
    notifySettled = true,
  ): Promise<void> {
    const message = toErrorMessage(error)
    this.logger.error({ msg: '视频工作室任务失败', generationId, step, attempt, reason: message })
    try {
      const update = await this.generationRepository.update(
        { id: generationId, status: STEP_RUNNING_STATUS[step], attempt },
        {
          status: VideoGenerationStatus.FAILED,
          failedStage: STEP_FAILED_STAGE[step],
          error: message,
        },
      )
      if (update.affected && step === STUDIO_STEP.SCRIPT && notifySettled) {
        const event: VideoScriptSettledEvent = { generationId, error: message }
        this.events.emit(VideoEvent.SCRIPT_SETTLED, event)
      }
    } catch (bookkeeping) {
      // 原始错误对排查更有用，记录状态失败只写日志
      this.logger.error({
        msg: '记录视频工作室任务失败状态时出错',
        generationId,
        reason: toErrorMessage(bookkeeping),
      })
    }
  }
}
