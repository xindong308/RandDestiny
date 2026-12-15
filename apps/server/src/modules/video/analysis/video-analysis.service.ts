/**
 * @file 视频分析服务
 * @description 视频分析任务的上传创建、按链接创建（视频由分析任务下载）、列表（可按状态与来源过滤）、详情、媒体定位（只确认存在与大小，内容由媒体交付服务流式写出）、重新分析与重新校验。上传文件由 multer 写入临时文件，按文件签名识别格式、流式计算 sha256 后流式写入存储，提交分析时先用带 attempt 的条件更新推进到 analyzing（防止并发重复提交），提交成功后再按确定性 jobId 投递 video-analysis 队列；执行中的分析或校验不允许再次提交，队列中已没有对应任务的“中断”状态可以重新提交。
 */
import { randomUUID } from 'crypto'
import { InjectQueue } from '@nestjs/bullmq'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Queue } from 'bullmq'
import { type FindOptionsWhere, Repository } from 'typeorm'
import {
  type CreateVideoAnalysisLinkRequest,
  type CreateVideoAnalysisRequest,
  type PageResult,
  type VideoAnalysis,
  type VideoAnalysisListQuery,
  VideoAnalysisOrigin,
  VideoAnalysisStatus,
} from '@knowframe/shared'
import { DEFAULT_JOB_OPTIONS } from '@configs/queue.config'
import { JobName, QueueName } from '@enums/queue.enum'
import { BusinessException } from '@exceptions/business.exception'
import { STORAGE_PORT, type StoragePort } from '@integrations/storage/storage.port'
import { toPageResult, toSkipTake } from '@utils/pagination.util'
import { VideoAnalysisEntity } from '../entities/video-analysis.entity'
import type { StoredMedia } from '../studio/media.util'
import { inspectUploadedVideo, type UploadedVideoFile } from '../studio/video-upload'
import { LIVE_JOB_STATES, toErrorMessage } from '../studio/video-studio.jobs'
import { resolveAnalysisTitle } from './analysis-upload'
import { canReview, VideoAnalysisReviewService } from './video-analysis-review.service'
import {
  type AnalysisRunJobData,
  analysisRunJobId,
  analysisSourceStorageKey,
} from './video-analysis.jobs'
import { type AnalysisRuntime, toVideoAnalysisView } from './video-analysis.mapper'

/** multer 磁盘存储解析出的上传文件中本服务用到的部分 */
export type UploadedAnalysisVideo = UploadedVideoFile

@Injectable()
export class VideoAnalysisService {
  private readonly logger = new Logger(VideoAnalysisService.name)

  constructor(
    @InjectRepository(VideoAnalysisEntity)
    private readonly analysisRepository: Repository<VideoAnalysisEntity>,
    @InjectQueue(QueueName.VIDEO_ANALYSIS)
    private readonly analysisQueue: Queue<AnalysisRunJobData>,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly reviewService: VideoAnalysisReviewService,
  ) {}

  async create(
    input: CreateVideoAnalysisRequest,
    file: UploadedAnalysisVideo | undefined,
  ): Promise<VideoAnalysis> {
    const video = await inspectUploadedVideo(file)
    const { sniffed } = video

    const id = randomUUID()
    const storageKey = analysisSourceStorageKey(id, sniffed.extension)
    await this.storage.putFile({
      key: storageKey,
      filePath: video.path,
      contentType: sniffed.contentType,
    })
    const analysis = this.newAnalysis({
      id,
      title: resolveAnalysisTitle(input.title, file?.originalname, new Date()),
      sourceUrl: input.sourceUrl ?? null,
      note: input.note ?? null,
      origin: VideoAnalysisOrigin.UPLOAD,
      aspects: input.aspects,
      storageKey,
      contentType: sniffed.contentType,
      bytes: video.bytes,
      sha256: video.sha256,
    })
    await this.analysisRepository.insert(analysis)
    this.logger.log({ msg: '已创建视频分析任务', analysisId: id, bytes: analysis.bytes })
    await this.submitRun(analysis)
    return this.get(id)
  }

  /** 按链接创建分析：服务端在分析任务中下载视频 */
  async createFromLink(input: CreateVideoAnalysisLinkRequest): Promise<VideoAnalysis> {
    const id = randomUUID()
    const analysis = this.newAnalysis({
      id,
      title: resolveAnalysisTitle(input.title, undefined, new Date()),
      sourceUrl: input.url,
      note: input.note ?? null,
      origin: VideoAnalysisOrigin.LINK,
      aspects: input.aspects,
      storageKey: null,
      contentType: null,
      bytes: null,
      sha256: null,
    })
    await this.analysisRepository.insert(analysis)
    this.logger.log({
      msg: '已按链接创建视频分析任务',
      analysisId: id,
      origin: analysis.origin,
    })
    await this.submitRun(analysis)
    return this.get(id)
  }

  async list(query: VideoAnalysisListQuery): Promise<PageResult<VideoAnalysis>> {
    const where: FindOptionsWhere<VideoAnalysisEntity> = {
      ...(query.status && { status: query.status }),
      ...(query.origin && { origin: query.origin }),
    }
    const [analyses, total] = await this.analysisRepository.findAndCount({
      where,
      order: { createdAt: 'DESC', id: 'DESC' },
      ...toSkipTake(query),
    })
    const views = await Promise.all(
      analyses.map(async item => toVideoAnalysisView(item, await this.runtimeOf(item))),
    )
    return toPageResult(views, total, query)
  }

  async get(id: string): Promise<VideoAnalysis> {
    const analysis = await this.findOrFail(id)
    return toVideoAnalysisView(analysis, await this.runtimeOf(analysis))
  }

  async getMedia(id: string): Promise<StoredMedia> {
    const analysis = await this.findOrFail(id)
    const { storageKey, contentType } = analysis
    const stat = storageKey && contentType ? await this.storage.stat(storageKey) : null
    if (!storageKey || !contentType || !stat) throw BusinessException.notFound('视频文件', id)
    return { key: storageKey, contentType, size: stat.size }
  }

  /** 重新分析；分析仍在队列中执行时返回 409 */
  async rerun(id: string): Promise<VideoAnalysis> {
    const analysis = await this.findOrFail(id)
    const { running } = await this.runtimeOf(analysis)
    if (running) throw BusinessException.invalidState('该视频正在分析中，请稍后再试')
    await this.submitRun(analysis)
    return this.get(id)
  }

  /** 重新校验分析结果；还没有完成分析或校验仍在执行时返回 409 */
  async rereview(id: string): Promise<VideoAnalysis> {
    const analysis = await this.findOrFail(id)
    if (!canReview(analysis)) throw BusinessException.invalidState('请先完成分析再校验')
    if (await this.reviewService.isRunning(analysis)) {
      throw BusinessException.invalidState('校验正在进行中，请稍后再试')
    }
    await this.reviewService.submit(id)
    return this.get(id)
  }

  private newAnalysis(
    fields: Pick<
      VideoAnalysisEntity,
      | 'id'
      | 'title'
      | 'sourceUrl'
      | 'note'
      | 'origin'
      | 'aspects'
      | 'storageKey'
      | 'contentType'
      | 'bytes'
      | 'sha256'
    >,
  ): VideoAnalysisEntity {
    return this.analysisRepository.create({
      ...fields,
      mediaSimulated: false,
      durationSec: null,
      width: null,
      height: null,
      frameTimes: null,
      status: VideoAnalysisStatus.PENDING,
      error: null,
      engine: null,
      result: null,
      attempt: 0,
      reviewStatus: null,
      reviewScorecard: null,
      reviewError: null,
      reviewAttempt: 0,
      reviewUpdatedAt: null,
    })
  }

  private async findOrFail(id: string): Promise<VideoAnalysisEntity> {
    const analysis = await this.analysisRepository.findOne({ where: { id } })
    if (!analysis) throw BusinessException.notFound('视频分析', id)
    return analysis
  }

  /** 状态显示分析中时，以当前 attempt 对应的队列任务是否还在排队或执行来判断 */
  private async runtimeOf(analysis: VideoAnalysisEntity): Promise<AnalysisRuntime> {
    const reviewRunning = await this.reviewService.isRunning(analysis)
    if (analysis.status !== VideoAnalysisStatus.ANALYZING) {
      return { running: false, interrupted: false, reviewRunning }
    }
    const state = await this.analysisQueue.getJobState(
      analysisRunJobId(analysis.id, analysis.attempt),
    )
    const running = LIVE_JOB_STATES.has(state)
    return { running, interrupted: !running, reviewRunning }
  }

  private async submitRun(current: VideoAnalysisEntity): Promise<void> {
    const analysisId = current.id
    const attempt = current.attempt + 1
    const result = await this.analysisRepository.update(
      { id: analysisId, attempt: current.attempt },
      { status: VideoAnalysisStatus.ANALYZING, attempt, error: null },
    )
    if (!result.affected) {
      throw BusinessException.invalidState('该视频分析已被其他请求提交，请刷新后重试')
    }

    const jobId = analysisRunJobId(analysisId, attempt)
    try {
      // 分析耗时长、成本高，失败后由用户决定是否重新提交，不自动重试
      await this.analysisQueue.add(
        JobName.ANALYSIS_RUN,
        { analysisId, attempt },
        {
          ...DEFAULT_JOB_OPTIONS,
          attempts: 1,
          jobId,
        },
      )
    } catch (error) {
      await this.analysisRepository.update(
        { id: analysisId, attempt, status: VideoAnalysisStatus.ANALYZING },
        { status: VideoAnalysisStatus.FAILED, error: toErrorMessage(error, '下发任务失败：') },
      )
      throw error
    }
    this.logger.log({ msg: '已提交视频分析任务', analysisId, attempt, jobId })
  }
}
