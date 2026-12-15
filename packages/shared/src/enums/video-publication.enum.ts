/**
 * @file 视频发布枚举
 * @description 定义成片发布记录的状态与发布数据列表的排序方式；发布改为人工登记后，登记即视为已发布。
 */

/** 发布记录状态：人工在平台发布成片后登记，登记即已发布 */
export const VideoPublicationStatus = {
  PUBLISHED: 'published',
} as const
export type VideoPublicationStatus =
  (typeof VideoPublicationStatus)[keyof typeof VideoPublicationStatus]

/** 发布数据列表排序：最近登记、播放量、互动率 */
export const VideoPublicationSort = {
  RECENT: 'recent',
  VIEWS: 'views',
  ENGAGEMENT: 'engagement',
} as const
export type VideoPublicationSort = (typeof VideoPublicationSort)[keyof typeof VideoPublicationSort]
