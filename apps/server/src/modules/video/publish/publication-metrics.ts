/**
 * @file 发布数据计算
 * @description 发布数据相关的纯函数：把人工填报的累计数据补上互动率并校验、汇总多条发布登记记录的数据（只统计填报过数据的记录，完播率按播放加权）。
 */
import {
  type VideoPublicationMetrics,
  VideoPublicationMetricsSchema,
  type VideoPublicationStats,
  VideoPublicationStatus,
} from '@knowframe/shared'

type MetricInputs = Omit<VideoPublicationMetrics, 'engagementRate'>

function interactionsOf(m: Pick<MetricInputs, 'likes' | 'comments' | 'shares' | 'saves'>): number {
  return m.likes + m.comments + m.shares + m.saves
}

const round = (value: number, digits: number): number => Number(value.toFixed(digits))

/** 互动率 =（点赞 + 评论 + 分享 + 收藏）/ 播放；播放为 0 时为 0 */
export function toPublicationMetrics(raw: MetricInputs): VideoPublicationMetrics {
  const engagementRate = raw.views > 0 ? round(interactionsOf(raw) / raw.views, 4) : 0
  return VideoPublicationMetricsSchema.parse({ ...raw, engagementRate })
}

export interface PublicationStatsRow {
  status: VideoPublicationStatus
  metrics: VideoPublicationMetrics | null
}

export function summarizePublications(rows: readonly PublicationStatsRow[]): VideoPublicationStats {
  const stats: VideoPublicationStats = {
    total: rows.length,
    published: 0,
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    followersGained: 0,
    engagementRate: 0,
    completionRate: null,
  }
  let weightedCompletion = 0
  for (const row of rows) {
    if (row.status === VideoPublicationStatus.PUBLISHED) stats.published += 1
    const m = row.status === VideoPublicationStatus.PUBLISHED ? row.metrics : null
    if (!m) continue
    stats.views += m.views
    stats.likes += m.likes
    stats.comments += m.comments
    stats.shares += m.shares
    stats.saves += m.saves
    stats.followersGained += m.followersGained
    weightedCompletion += m.completionRate * m.views
  }
  if (stats.views > 0) {
    stats.engagementRate = round(interactionsOf(stats) / stats.views, 4)
    stats.completionRate = round(weightedCompletion / stats.views, 4)
  }
  return stats
}
