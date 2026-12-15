/**
 * @file 视频发布 schema
 * @description 成片发布为人工登记制：用户把成片手动发布到社媒平台后，按投放位置登记发布结果（平台链接与发布时间），之后可手动填报播放与互动数据、查看数据汇总与单条趋势；一次登记一个投放位置，同一成片在同一投放位置只有一条记录。
 */
import { z } from 'zod'
import { VIDEO_MAX_HASHTAGS, VIDEO_MAX_PUBLISH_COPY } from '../constants/video-studio.constants'
import { VideoPublicationSort, VideoPublicationStatus } from '../enums/video-publication.enum'
import { PublishMarket, PublishPlacement, PublishPlatform } from '../enums/video-studio.enum'
import { PaginationQuerySchema, hashtagList } from './common.schema'

/** 平台展示的视频数据；互动率由服务端按（点赞 + 评论 + 分享 + 收藏）/ 播放计算 */
export const VideoPublicationMetricsSchema = z.object({
  views: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  shares: z.number().int().min(0),
  saves: z.number().int().min(0),
  /** 因该视频新增的粉丝数 */
  followersGained: z.number().int().min(0),
  /** 平均观看时长（秒） */
  avgWatchSec: z.number().min(0),
  /** 完播率，0–1 */
  completionRate: z.number().min(0).max(1),
  /** 互动率，播放为 0 时为 0 */
  engagementRate: z.number().min(0),
})
export type VideoPublicationMetrics = z.infer<typeof VideoPublicationMetricsSchema>

/** 一条发布登记记录：一个成片登记到一个投放位置 */
export const VideoPublicationSchema = z.object({
  id: z.uuid(),
  renderId: z.uuid(),
  /** 成片对应的生成任务；上传的成片为 null */
  generationId: z.uuid().nullable(),
  title: z.string().nullable(),
  platform: z.enum(PublishPlatform),
  placement: z.enum(PublishPlacement),
  market: z.enum(PublishMarket),
  caption: z.string(),
  hashtags: z.array(z.string()),
  status: z.enum(VideoPublicationStatus),
  /** 用户在平台发布后的视频链接 */
  externalUrl: z.url().nullable(),
  /** 发布时间；登记时不填则取登记时间 */
  publishedAt: z.iso.datetime().nullable(),
  /** 最近一次填报的数据；还没填报过为 null */
  metrics: VideoPublicationMetricsSchema.nullable(),
  metricsUpdatedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})
export type VideoPublication = z.infer<typeof VideoPublicationSchema>

/** 登记一次发布：caption / hashtags 不传时使用生成任务的发布文案与推荐 Hashtag */
export const RegisterVideoPublicationRequestSchema = z.object({
  renderId: z.uuid(),
  placement: z.enum(PublishPlacement),
  /** 用户发布后在平台拿到的视频链接；只接受 http(s)，防止脚本协议链接进入页面 */
  externalUrl: z
    .url()
    .max(2000)
    .refine(value => /^https?:\/\//i.test(value), '链接必须是 http(s) 地址'),
  /** 实际发布时间；不填时取登记时间 */
  publishedAt: z.iso.datetime().optional(),
  caption: z.string().trim().max(VIDEO_MAX_PUBLISH_COPY).optional(),
  hashtags: hashtagList(VIDEO_MAX_HASHTAGS).optional(),
})
export type RegisterVideoPublicationRequest = z.infer<typeof RegisterVideoPublicationRequestSchema>

const publicationFilters = {
  platform: z.enum(PublishPlatform).optional(),
  placement: z.enum(PublishPlacement).optional(),
  renderId: z.uuid().optional(),
}

export const VideoPublicationListQuerySchema = PaginationQuerySchema.extend({
  ...publicationFilters,
  sort: z.enum(VideoPublicationSort).default(VideoPublicationSort.RECENT),
})
export type VideoPublicationListQuery = z.infer<typeof VideoPublicationListQuerySchema>

export const VideoPublicationStatsQuerySchema = z.object(publicationFilters)
export type VideoPublicationStatsQuery = z.infer<typeof VideoPublicationStatsQuerySchema>

/** 发布数据汇总；数据只统计已填报数据的记录 */
export const VideoPublicationStatsSchema = z.object({
  total: z.number().int().min(0),
  published: z.number().int().min(0),
  views: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  shares: z.number().int().min(0),
  saves: z.number().int().min(0),
  followersGained: z.number().int().min(0),
  /** 总互动 / 总播放 */
  engagementRate: z.number().min(0),
  /** 按播放加权的平均完播率；没有数据为 null */
  completionRate: z.number().min(0).max(1).nullable(),
})
export type VideoPublicationStats = z.infer<typeof VideoPublicationStatsSchema>

const VideoPublicationMetricPointSchema = z.object({
  capturedAt: z.iso.datetime(),
  metrics: VideoPublicationMetricsSchema,
})
export type VideoPublicationMetricPoint = z.infer<typeof VideoPublicationMetricPointSchema>

/** 单条发布的数据趋势：每次填报记录一个点，按时间正序 */
export const VideoPublicationTrendSchema = z.object({
  publicationId: z.uuid(),
  points: z.array(VideoPublicationMetricPointSchema),
})
export type VideoPublicationTrend = z.infer<typeof VideoPublicationTrendSchema>

/** 人工填报一条发布记录的平台数据 */
export const UpdateVideoPublicationMetricsRequestSchema = z.object({
  metrics: VideoPublicationMetricsSchema.omit({ engagementRate: true }),
})
export type UpdateVideoPublicationMetricsRequest = z.infer<
  typeof UpdateVideoPublicationMetricsRequestSchema
>
