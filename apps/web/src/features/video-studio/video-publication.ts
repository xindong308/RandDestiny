/**
 * @file 发布记录展示与表单
 * @description 纯函数：发布登记状态标签、成片在列表中的登记状态汇总、平台与投放位置展示名、百分比格式、发布对话框中各投放位置的可选状态与登记请求构造（Hashtag 按共享规则规范化与校验）、人工填报数据请求构造，以及趋势图的指标取值与坐标计算。
 */
import {
  findPublishPlacement,
  findPublishPlatform,
  PUBLISH_PLACEMENTS,
  PUBLISH_PLATFORMS,
  type PublishPlacement,
  RegisterVideoPublicationRequestSchema,
  type RegisterVideoPublicationRequest,
  UpdateVideoPublicationMetricsRequestSchema,
  type UpdateVideoPublicationMetricsRequest,
  type VideoPublication,
  type VideoPublicationMetricPoint,
  type VideoPublicationMetrics,
  VideoPublicationStatus,
} from '@knowframe/shared'
import { EMPTY_VALUE } from '@/lib/format'
import type { StatusBadge } from './generation-status'
import { placementShortLabel } from './publish-options'

export const PUBLICATION_STATUS_META: Record<VideoPublicationStatus, StatusBadge> = {
  [VideoPublicationStatus.PUBLISHED]: { label: '已发布', color: 'success' },
}

export function publicationStatusBadge(publication: Pick<VideoPublication, 'status'>): StatusBadge {
  return PUBLICATION_STATUS_META[publication.status]
}

/** 成片列表中的发布登记状态：按已登记的投放位置数 */
export function summarizeRenderPublications(
  publications: readonly Pick<VideoPublication, 'status'>[],
): StatusBadge {
  const published = publications.filter(item => item.status === VideoPublicationStatus.PUBLISHED)
  if (published.length === 0) return { label: '未登记发布', color: 'default' }
  return { label: `已登记 ${published.length} 处`, color: 'success' }
}

export function placementLabel(placement: PublishPlacement): string {
  const profile = findPublishPlacement(placement)
  const platform = profile ? findPublishPlatform(profile.platformId) : undefined
  if (!profile || !platform) return placement
  return `${platform.label} · ${placementShortLabel(platform.label, profile.label)}`
}

export function formatPercent(rate: number | null | undefined, digits = 1): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return EMPTY_VALUE
  return `${(rate * 100).toFixed(digits)}%`
}

export interface PlacementChoice {
  value: PublishPlacement
  label: string
  /** 已登记过发布，不能再登记 */
  disabled: boolean
  /** 该投放位置已有的登记记录 */
  existing: VideoPublication | undefined
}

export interface PlacementChoiceGroup {
  platform: string
  choices: PlacementChoice[]
}

/** 发布对话框中按平台分组的投放位置；已登记的记录不能再登记 */
export function buildPlacementChoices(
  existing: readonly VideoPublication[],
): PlacementChoiceGroup[] {
  return PUBLISH_PLATFORMS.map(platform => ({
    platform: platform.label,
    choices: PUBLISH_PLACEMENTS.filter(item => item.platformId === platform.id).map(item => {
      const record = existing.find(publication => publication.placement === item.id)
      return {
        value: item.id,
        label: placementShortLabel(platform.label, item.label),
        disabled: Boolean(record),
        existing: record,
      }
    }),
  }))
}

export interface PublishFormValues {
  placement: PublishPlacement
  externalUrl: string
  /** 用户实际发布的时间，空字符串表示使用登记时间 */
  publishedAt: string
  caption: string
  hashtags: string[]
}

export type PublishRequestResult =
  { ok: true; value: RegisterVideoPublicationRequest } | { ok: false; error: string }

export function buildPublishRequest(
  renderId: string,
  values: PublishFormValues,
): PublishRequestResult {
  const parsed = RegisterVideoPublicationRequestSchema.safeParse({
    renderId,
    placement: values.placement,
    externalUrl: values.externalUrl,
    ...(values.publishedAt ? { publishedAt: values.publishedAt } : {}),
    caption: values.caption,
    hashtags: values.hashtags,
  })
  if (parsed.success) return { ok: true, value: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? '登记内容不合法' }
}

export type MetricsRequestResult =
  { ok: true; value: UpdateVideoPublicationMetricsRequest } | { ok: false; error: string }

/** 人工填报的平台数据：互动率由服务端计算，表单里不收集 */
export function buildMetricsRequest(
  values: Omit<UpdateVideoPublicationMetricsRequest['metrics'], 'engagementRate'>,
): MetricsRequestResult {
  const parsed = UpdateVideoPublicationMetricsRequestSchema.safeParse({ metrics: values })
  if (parsed.success) return { ok: true, value: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? '数据不合法' }
}

export const TREND_METRICS = ['views', 'interactions', 'likes', 'followersGained'] as const
export type TrendMetric = (typeof TREND_METRICS)[number]

export const TREND_METRIC_LABELS: Record<TrendMetric, string> = {
  views: '播放',
  interactions: '互动（赞 + 评 + 转 + 藏）',
  likes: '点赞',
  followersGained: '新增粉丝',
}

export function metricValue(metrics: VideoPublicationMetrics, metric: TrendMetric): number {
  if (metric === 'interactions') {
    return metrics.likes + metrics.comments + metrics.shares + metrics.saves
  }
  return metrics[metric]
}

export interface ChartBox {
  width: number
  height: number
  padding: number
}

export interface ChartPoint {
  x: number
  y: number
  value: number
  capturedAt: string
}

/** 横轴按填报时间等比例分布（只有一个点时居中），纵轴从 0 到最大值；最大值为 0 时画在底部 */
export function buildChartPoints(
  points: readonly VideoPublicationMetricPoint[],
  metric: TrendMetric,
  box: ChartBox,
): ChartPoint[] {
  if (points.length === 0) return []
  const times = points.map(point => new Date(point.capturedAt).getTime())
  const start = Math.min(...times)
  const span = Math.max(...times) - start
  const values = points.map(point => metricValue(point.metrics, metric))
  const max = Math.max(...values)
  const innerWidth = box.width - box.padding * 2
  const innerHeight = box.height - box.padding * 2
  return points.map((point, index) => {
    const time = times[index] ?? start
    const value = values[index] ?? 0
    return {
      x: box.padding + (span > 0 ? ((time - start) / span) * innerWidth : innerWidth / 2),
      y: box.padding + innerHeight - (max > 0 ? (value / max) * innerHeight : 0),
      value,
      capturedAt: point.capturedAt,
    }
  })
}

export function toSvgPath(points: readonly Pick<ChartPoint, 'x' | 'y'>[]): string {
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ')
}
