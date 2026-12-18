/**
 * @file 队列与任务名称
 * @description 集中定义 BullMQ 队列名和任务名，避免魔法字符串。
 */

export const QueueName = {
  /** 视频工作室：脚本生成与渲染，耗时长，单并发执行 */
  VIDEO_STUDIO: 'video-studio',
  /** 外部镜头生成与后续合成，不阻塞脚本编写 */
  VIDEO_CLIPS: 'video-clips',
  /** 视频分析：Agent 分析参考/竞品视频与 bot 校验 */
  VIDEO_ANALYSIS: 'video-analysis',
  /** 视频脚本与视频分析的 bot 校验：调用外部 bot，不占用本机渲染与抽帧资源 */
  VIDEO_REVIEW: 'video-review',
  /** 角色设定图：本机 Agent 生图耗时长，单并发执行 */
  VIDEO_PRODUCT_VIEWS: 'video-product-views',
  /** 分镜参考图：逐镜头生成各镜头的首帧/参考图，单并发执行 */
  VIDEO_SHOT_REFERENCE: 'video-shot-reference',
} as const
export type QueueName = (typeof QueueName)[keyof typeof QueueName]

export const JobName = {
  STUDIO_SCRIPT: 'studio-script',
  STUDIO_RENDER: 'studio-render',
  /** Agent 生成角色设定图 */
  PRODUCT_VIEWS_GENERATE: 'product-views-generate',
  /** 图像模型生成分镜参考图 */
  SHOT_REFERENCE_GENERATE: 'shot-reference-generate',
  /** bot 校验视频脚本 */
  STUDIO_SCRIPT_REVIEW: 'studio-script-review',
  ANALYSIS_RUN: 'analysis-run',
  /** bot 校验视频分析 */
  ANALYSIS_REVIEW: 'analysis-review',
} as const
export type JobName = (typeof JobName)[keyof typeof JobName]
