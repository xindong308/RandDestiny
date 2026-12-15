/**
 * @file 视频发布映射
 * @description 把发布登记记录实体与数据快照显式映射为共享包中的 VideoPublication 与趋势点。
 */
import type { VideoPublication, VideoPublicationMetricPoint } from '@knowframe/shared'
import type { VideoPublicationSnapshotEntity } from '../entities/video-publication-snapshot.entity'
import type { VideoPublicationEntity } from '../entities/video-publication.entity'

export function toVideoPublicationView(entity: VideoPublicationEntity): VideoPublication {
  return {
    id: entity.id,
    renderId: entity.renderId,
    generationId: entity.generationId,
    title: entity.title,
    platform: entity.platform,
    placement: entity.placement,
    market: entity.market,
    caption: entity.caption,
    hashtags: entity.hashtags,
    status: entity.status,
    externalUrl: entity.externalUrl,
    publishedAt: entity.publishedAt?.toISOString() ?? null,
    metrics: entity.metrics,
    metricsUpdatedAt: entity.metricsUpdatedAt?.toISOString() ?? null,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  }
}

export function toMetricPoint(
  snapshot: VideoPublicationSnapshotEntity,
): VideoPublicationMetricPoint {
  return { capturedAt: snapshot.capturedAt.toISOString(), metrics: snapshot.metrics }
}
