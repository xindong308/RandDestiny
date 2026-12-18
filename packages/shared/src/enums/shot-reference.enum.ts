/**
 * @file 分镜参考图枚举
 * @description 逐镜头分镜参考图（首帧，一张图合一）的生成状态与来源（用户上传或 AI 图像模型生成）。
 */

/** 分镜参考图状态：none 表示该镜头还没有参考图 */
export const ShotReferenceStatus = {
  NONE: 'none',
  PENDING: 'pending',
  RUNNING: 'running',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
} as const
export type ShotReferenceStatus = (typeof ShotReferenceStatus)[keyof typeof ShotReferenceStatus]

/** 分镜参考图来源 */
export const ShotReferenceSource = {
  /** 用户上传 */
  USER: 'user',
  /** AI 图像模型生成 */
  AI: 'ai',
} as const
export type ShotReferenceSource = (typeof ShotReferenceSource)[keyof typeof ShotReferenceSource]