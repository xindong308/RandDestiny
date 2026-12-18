/**
 * @file 分镜参考图枚举
 * @description 逐镜头分镜参考图的角色（首帧 or 参考图）、生成状态与来源（用户上传或 AI 图像模型生成）；每个镜头首帧最多 1 张、参考图若干，合计最多 3 张。
 */

/** 分镜参考图角色：首帧（每镜头最多 1 张）或参考图（每镜头若干，合计不超过上限） */
export const ShotReferenceRole = {
  FIRST_FRAME: 'first_frame',
  REFERENCE: 'reference',
} as const
export type ShotReferenceRole = (typeof ShotReferenceRole)[keyof typeof ShotReferenceRole]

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