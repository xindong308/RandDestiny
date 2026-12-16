/**
 * @file 镜头素材查询与复用服务
 * @description 按画面和声音请求复用镜头，提供素材查询、剪辑来源校验与提交结果未知素材的人工处置。只允许同一任务内已完成、按分镜匹配的素材进入合成；默认画质与模型来自模型设置，提交前按视频模型声明的画质、时长、首帧、声音与参考图数量校验，并按上限裁剪参考图；人工确认厂商侧未生成时把结果未知或提交超时的素材标记为失败，供后续明确重做。
 */
import { randomUUID } from 'crypto'
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import {
  ErrorCode,
  VideoClipGuideMode,
  VideoClipSplitMode,
  VideoClipStatus,
  type VideoEdit,
  WHOLE_VIDEO_SHOT_INDEX,
  type VideoClip,
  type VideoStudioMeta,
} from '@knowframe/shared'
import type { Env } from '@configs/env.config'
import { BusinessException } from '@exceptions/business.exception'
import { STORAGE_PORT, type StoragePort } from '@integrations/storage/storage.port'
import {
  describeVideoGenRequest,
  VIDEO_GEN_PORT,
  type VideoGenPort,
  type VideoGenRequest,
} from '@integrations/video-gen/video-gen.port'
import { sha256 } from '@utils/hash.util'
import { isUniqueViolation } from '@utils/db-error.util'
import { VideoClipEntity } from '../entities/video-clip.entity'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { StoredMedia } from '../studio/media.util'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import {
  describeClipDurationProblem,
  describeClipGuideProblem,
  describeClipReferenceProblem,
  describeClipSpecProblem,
  limitClipReferences,
} from '../settings/clip-model-catalog'
import { type ClipPlanAssets, type PlannedClip, planClipInputs } from './clip-plan'

/** 新快照记录 apiVersion；旧的本机快照记录 workflowVersion，读取时兼容展示 */
function apiVersionOf(request: VideoGenRequest): string {
  const current = (request as { apiVersion?: unknown }).apiVersion
  if (typeof current === 'string' && current.trim()) return current
  const legacy = (request as { workflowVersion?: unknown }).workflowVersion
  return typeof legacy === 'string' && legacy.trim() ? legacy : 'legacy'
}

@Injectable()
export class VideoClipService {
  private readonly logger = new Logger(VideoClipService.name)

  constructor(
    @InjectRepository(VideoClipEntity) private readonly clips: Repository<VideoClipEntity>,
    @Inject(VIDEO_GEN_PORT) private readonly generator: VideoGenPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly modelSettings: ModelRuntimeConfig,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** 运行信息中的镜头生成引擎与默认画质、模型；尚未配置模型时只返回引擎信息 */
  async engineInfo(): Promise<VideoStudioMeta['clipEngine']> {
    const { engine } = this.generator
    try {
      const [model, resolution] = await Promise.all([
        this.modelSettings.clipModel(),
        this.modelSettings.defaultClipResolution(),
      ])
      return {
        id: engine.id,
        label: engine.label,
        defaultResolution: resolution,
        defaultModel: model.id,
      }
    } catch {
      return { id: engine.id, label: engine.label }
    }
  }

  async validateRender(generation: VideoGenerationEntity, regenerateIds: string[]): Promise<void> {
    await this.assertClipSpec(generation)
    this.plan(generation)
    for (const id of regenerateIds) {
      const clip = await this.clips.findOne({ where: { id, generationId: generation.id } })
      if (
        !clip ||
        (clip.status !== VideoClipStatus.SUCCEEDED && clip.status !== VideoClipStatus.FAILED)
      ) {
        throw BusinessException.invalidState(
          '只能重新生成已完成或明确失败的素材；状态未知时请先核对原任务',
        )
      }
    }
  }

  /** 提交镜头生成前校验：模型、画质、引导方式、声音与每个镜头的时长必须被模型支持 */
  private async assertClipSpec(generation: VideoGenerationEntity): Promise<void> {
    const [model, defaultResolution] = await Promise.all([
      this.modelSettings.clipModel(generation.clipModel),
      this.modelSettings.defaultClipResolution(),
    ])
    const problem = describeClipSpecProblem({
      model,
      resolution: generation.clipResolution ?? defaultResolution,
    })
    if (problem)
      throw new BusinessException(ErrorCode.VALIDATION_FAILED, problem, HttpStatus.BAD_REQUEST)
    const guideProblem = describeClipGuideProblem(
      model,
      generation.clipGuideMode ?? VideoClipGuideMode.REFERENCE,
      generation.clipAudio ?? false,
    )
    if (guideProblem)
      throw new BusinessException(ErrorCode.VALIDATION_FAILED, guideProblem, HttpStatus.BAD_REQUEST)
    for (const { input } of this.plan(generation)) {
      const durationProblem = describeClipDurationProblem(model, input.durationSec)
      if (durationProblem)
        throw new BusinessException(
          ErrorCode.VALIDATION_FAILED,
          durationProblem,
          HttpStatus.BAD_REQUEST,
        )
    }
  }

  async editSources(
    generation: VideoGenerationEntity,
    edit: VideoEdit,
  ): Promise<VideoClipEntity[]> {
    const single = generation.clipSplitMode === VideoClipSplitMode.SINGLE
    if (!generation.shots.length || edit.clipIds.length !== (single ? 1 : generation.shots.length))
      throw BusinessException.invalidState('请为当前时间轴的每个镜头选择一个素材')
    if (edit.captions.some(row => row.endSec > generation.durationSec))
      throw BusinessException.invalidState('字幕超出了成片时长')
    const rows = await this.clips.find({
      where: {
        generationId: generation.id,
        id: In(edit.clipIds),
        status: VideoClipStatus.SUCCEEDED,
      },
    })
    return edit.clipIds.map((id, i) => {
      const row = rows.find(item => item.id === id)
      if (!row?.storageKey || row.shotIndex !== (single ? WHOLE_VIDEO_SHOT_INDEX : i))
        throw BusinessException.invalidState('素材缺失、尚未完成或与分镜不匹配，请重新选择')
      return row
    })
  }

  async list(generationId: string): Promise<VideoClip[]> {
    const rows = await this.clips.find({
      where: { generationId },
      order: { createdAt: 'DESC' },
      take: 200,
    })
    return rows.map(clip => {
      const spec = describeVideoGenRequest(clip.request)
      return {
        id: clip.id,
        generationId,
        shotIndex: clip.shotIndex,
        status: clip.status,
        apiVersion: apiVersionOf(clip.request),
        durationSec: clip.request.durationSec,
        resolution: spec?.resolution ?? null,
        model: spec?.model ?? null,
        audio: clip.request.audio === true,
        error: clip.error,
        mediaUrl: clip.storageKey
          ? `/api/v1/video-generations/${generationId}/clips/${clip.id}/media`
          : null,
        createdAt: clip.createdAt.toISOString(),
      }
    })
  }

  /** 人工确认厂商侧没有产出：付费提交不会自动重试，只有把卡住的素材标记失败后，才能明确地重新生成 */
  async abandon(generationId: string, clipId: string): Promise<VideoClip[]> {
    const clip = await this.clips.findOne({ where: { id: clipId, generationId } })
    if (!clip) throw BusinessException.notFound('镜头素材', clipId)
    // 提交超时后进程可能停在 submitting，超过单次提交请求超时即视为提交结果未知
    const submissionTimeoutMs = this.config.get('VIDEO_GEN_REQUEST_TIMEOUT_MS', { infer: true })
    const staleSubmission =
      clip.status === VideoClipStatus.SUBMITTING &&
      clip.updatedAt.getTime() < Date.now() - submissionTimeoutMs
    if (clip.status !== VideoClipStatus.UNKNOWN && !staleSubmission)
      throw BusinessException.invalidState('只有提交结果未知的素材可以确认未生成')
    const result = await this.clips.update(
      { id: clip.id, status: In([VideoClipStatus.UNKNOWN, VideoClipStatus.SUBMITTING]) },
      { status: VideoClipStatus.FAILED, error: '人工确认厂商侧未生成，可重新生成' },
    )
    if (!result.affected)
      throw BusinessException.invalidState('素材状态已被其它操作修改，请刷新后重试')
    this.logger.log({ msg: '人工确认镜头未生成', generationId, clipId })
    return this.list(generationId)
  }

  async media(generationId: string, id: string): Promise<StoredMedia> {
    const clip = await this.clips.findOne({ where: { id, generationId } })
    const key = clip?.storageKey
    const stat = key ? await this.storage.stat(key) : null
    if (!key || !stat) throw BusinessException.notFound('镜头素材', id)
    return { key, contentType: 'video/mp4', size: stat.size }
  }

  /** assets：已确认的设定图与人工上传的参考图、首帧图；配图变化会得到新的生成快照与新素材 */
  async prepare(
    generation: VideoGenerationEntity,
    assets: ClipPlanAssets,
  ): Promise<VideoClipEntity[]> {
    // 排队期间模型可能被替换：worker 执行前按当前模型重新校验，避免向云端提交不支持的参数
    await this.assertClipSpec(generation)
    const [model, defaultResolution] = await Promise.all([
      this.modelSettings.clipModel(generation.clipModel),
      this.modelSettings.defaultClipResolution(),
    ])
    const result: VideoClipEntity[] = []
    const spec = {
      resolution: generation.clipResolution ?? defaultResolution,
      model: model.id,
    }
    for (const { shotIndex, input } of this.plan(generation, assets)) {
      const referenceProblem = describeClipReferenceProblem(model, input.references?.length ?? 0)
      if (referenceProblem)
        throw new BusinessException(
          ErrorCode.VALIDATION_FAILED,
          referenceProblem,
          HttpStatus.BAD_REQUEST,
        )
      const limited = limitClipReferences(input, model.maxReferenceImages)
      const request = await this.generator.prepare({ ...limited, ...spec })
      result.push(await this.findOrCreate(generation, shotIndex, request))
    }
    return result
  }

  private plan(generation: VideoGenerationEntity, assets?: ClipPlanAssets): PlannedClip[] {
    return planClipInputs({
      shots: generation.shots,
      videoPrompt: generation.videoPrompt ?? '',
      negativePrompt: generation.negativePrompt,
      aspectRatio: generation.aspectRatio,
      splitMode: generation.clipSplitMode ?? VideoClipSplitMode.PER_SHOT,
      guideMode: generation.clipGuideMode ?? VideoClipGuideMode.REFERENCE,
      audio: generation.clipAudio ?? false,
      assets,
    })
  }

  private async findOrCreate(
    generation: VideoGenerationEntity,
    shotIndex: number,
    request: VideoGenRequest,
  ): Promise<VideoClipEntity> {
    const inputHash = sha256(Buffer.from(JSON.stringify(request)))
    const existing = await this.clips.find({
      where: { generationId: generation.id, inputHash, shotIndex },
      order: { createdAt: 'DESC' },
      take: 1,
    })
    const latest = existing[0]
    if (latest && !(generation.regenerateClipIds ?? []).includes(latest.id)) return latest
    const requestKey = sha256(
      Buffer.from(
        `${generation.id}-${shotIndex}-${inputHash}-${latest ? `replace-${latest.id}` : 'initial'}`,
      ),
    )
    const known = await this.clips.findOne({ where: { requestKey } })
    if (known) return known
    const clip = this.clips.create({
      id: randomUUID(),
      generationId: generation.id,
      shotIndex,
      inputHash,
      requestKey,
      request,
      status: VideoClipStatus.PENDING,
      externalId: null,
      providerTaskId: null,
      storageKey: null,
      error: null,
    })
    try {
      await this.clips.insert(clip)
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      const winner = await this.clips.findOne({ where: { requestKey } })
      if (winner) return winner
      throw error
    }
    return clip
  }
}
