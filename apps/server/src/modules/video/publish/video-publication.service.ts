/**
 * @file 视频发布登记服务
 * @description 成片发布为人工登记制：用户把成片手动发布到社媒平台后，按投放位置登记发布结果（平台链接与发布时间，文案与 Hashtag 不传时取生成任务的发布文案与推荐 Hashtag），同一成片在同一投放位置只有一条登记记录，重复登记返回 409；登记后可人工填报平台数据（写入冗余的播放量与互动率供列表排序，并保存数据趋势快照），以及按筛选条件查询列表、汇总与单条趋势。
 */
import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { type FindOptionsOrder, type FindOptionsWhere, Repository } from 'typeorm'
import {
  type PageResult,
  DEFAULT_PUBLISH_MARKET,
  findPublishPlacement,
  type RegisterVideoPublicationRequest,
  type UpdateVideoPublicationMetricsRequest,
  type VideoPublication,
  type VideoPublicationListQuery,
  VideoPublicationSort,
  type VideoPublicationStats,
  type VideoPublicationStatsQuery,
  type VideoPublicationTrend,
  VIDEO_PUBLICATION_MAX_TREND_POINTS,
} from '@knowframe/shared'
import { BusinessException } from '@exceptions/business.exception'
import { isUniqueViolation } from '@utils/db-error.util'
import { toPageResult, toSkipTake } from '@utils/pagination.util'
import { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoPublicationSnapshotEntity } from '../entities/video-publication-snapshot.entity'
import { VideoPublicationEntity } from '../entities/video-publication.entity'
import { VideoRenderEntity } from '../entities/video-render.entity'
import { summarizePublications, toPublicationMetrics } from './publication-metrics'
import { toMetricPoint, toVideoPublicationView } from './video-publication.mapper'

const SORT_ORDER: Record<VideoPublicationSort, FindOptionsOrder<VideoPublicationEntity>> = {
  [VideoPublicationSort.RECENT]: { createdAt: 'DESC', id: 'DESC' },
  [VideoPublicationSort.VIEWS]: { views: 'DESC', createdAt: 'DESC', id: 'DESC' },
  [VideoPublicationSort.ENGAGEMENT]: { engagementRate: 'DESC', createdAt: 'DESC', id: 'DESC' },
}

function filtersOf(query: VideoPublicationStatsQuery): FindOptionsWhere<VideoPublicationEntity> {
  const where: FindOptionsWhere<VideoPublicationEntity> = {}
  if (query.platform) where.platform = query.platform
  if (query.placement) where.placement = query.placement
  if (query.renderId) where.renderId = query.renderId
  return where
}

@Injectable()
export class VideoPublicationService {
  private readonly logger = new Logger(VideoPublicationService.name)

  constructor(
    @InjectRepository(VideoPublicationEntity)
    private readonly publicationRepository: Repository<VideoPublicationEntity>,
    @InjectRepository(VideoPublicationSnapshotEntity)
    private readonly snapshotRepository: Repository<VideoPublicationSnapshotEntity>,
    @InjectRepository(VideoRenderEntity)
    private readonly renderRepository: Repository<VideoRenderEntity>,
    @InjectRepository(VideoGenerationEntity)
    private readonly generationRepository: Repository<VideoGenerationEntity>,
  ) {}

  /** 登记一次发布：同一成片在同一投放位置重复登记返回 409 */
  async register(input: RegisterVideoPublicationRequest): Promise<VideoPublication> {
    const render = await this.renderRepository.findOne({ where: { id: input.renderId } })
    if (!render) throw BusinessException.notFound('成片', input.renderId)
    const existing = await this.publicationRepository.findOne({
      where: { renderId: render.id, placement: input.placement },
    })
    if (existing) {
      throw BusinessException.invalidState('该投放位置已登记过发布，不能重复登记')
    }
    const generation = render.generationId
      ? await this.generationRepository.findOne({ where: { id: render.generationId } })
      : null
    const profile = findPublishPlacement(input.placement)
    if (!profile) throw BusinessException.invalidState('投放位置不存在')
    let publication: VideoPublicationEntity
    try {
      publication = await this.publicationRepository.save({
        renderId: render.id,
        generationId: render.generationId,
        title: render.title,
        platform: profile.platformId,
        placement: input.placement,
        market: DEFAULT_PUBLISH_MARKET,
        caption: input.caption ?? generation?.publishCopy ?? '',
        hashtags: input.hashtags ?? generation?.hashtags ?? [],
        durationSec: generation?.durationSec ?? null,
        status: 'published' as VideoPublicationEntity['status'],
        externalUrl: input.externalUrl,
        publishedAt: input.publishedAt ? new Date(input.publishedAt) : new Date(),
        metrics: null,
        views: 0,
        engagementRate: 0,
        metricsUpdatedAt: null,
      })
    } catch (error) {
      // 并发登记绕过了上面的查重：唯一索引兜底转为 409
      if (isUniqueViolation(error)) {
        throw BusinessException.invalidState('该投放位置已登记过发布，不能重复登记')
      }
      throw error
    }
    this.logger.log({
      msg: '已登记成片发布',
      renderId: render.id,
      placement: input.placement,
      externalUrl: input.externalUrl,
    })
    return toVideoPublicationView(publication)
  }

  /** 人工填报一条登记记录的平台数据，并写入数据趋势快照 */
  async updateMetrics(
    id: string,
    input: UpdateVideoPublicationMetricsRequest,
  ): Promise<VideoPublication> {
    const publication = await this.findOrFail(id)
    const metrics = toPublicationMetrics(input.metrics)
    await this.publicationRepository.update(
      { id: publication.id },
      {
        metrics,
        views: metrics.views,
        engagementRate: metrics.engagementRate,
        metricsUpdatedAt: new Date(),
      },
    )
    await this.snapshotRepository.insert({
      publicationId: publication.id,
      capturedAt: new Date(),
      metrics,
    })
    this.logger.log({ msg: '已填报发布数据', publicationId: publication.id })
    return this.get(id)
  }

  async list(query: VideoPublicationListQuery): Promise<PageResult<VideoPublication>> {
    const [rows, total] = await this.publicationRepository.findAndCount({
      where: filtersOf(query),
      order: SORT_ORDER[query.sort],
      ...toSkipTake(query),
    })
    return toPageResult(rows.map(toVideoPublicationView), total, query)
  }

  async stats(query: VideoPublicationStatsQuery): Promise<VideoPublicationStats> {
    const rows = await this.publicationRepository.find({
      where: filtersOf(query),
      select: { id: true, status: true, metrics: true },
    })
    return summarizePublications(rows)
  }

  async get(id: string): Promise<VideoPublication> {
    return toVideoPublicationView(await this.findOrFail(id))
  }

  async trend(id: string): Promise<VideoPublicationTrend> {
    await this.findOrFail(id)
    const snapshots = await this.snapshotRepository.find({
      where: { publicationId: id },
      order: { capturedAt: 'DESC' },
      take: VIDEO_PUBLICATION_MAX_TREND_POINTS,
    })
    return { publicationId: id, points: snapshots.reverse().map(toMetricPoint) }
  }

  private async findOrFail(id: string): Promise<VideoPublicationEntity> {
    const publication = await this.publicationRepository.findOne({ where: { id } })
    if (!publication) throw BusinessException.notFound('发布登记', id)
    return publication
  }
}
