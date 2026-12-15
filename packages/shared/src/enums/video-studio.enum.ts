/**
 * @file 视频工作室枚举
 * @description 定义短视频任务状态、定向优化范围、失败阶段、画幅、成片来源、评分维度，以及人工发布的登记平台、投放位置、目标市场与输出语言。
 */

/** 生成任务状态：pending → scripting → scripted → rendering → clips_ready → composing → rendered，任一步失败为 failed */
export const VideoGenerationStatus = {
  PENDING: 'pending',
  SCRIPTING: 'scripting',
  SCRIPTED: 'scripted',
  CLIPS_READY: 'clips_ready',
  COMPOSING: 'composing',
  RENDERING: 'rendering',
  RENDERED: 'rendered',
  FAILED: 'failed',
} as const
export type VideoGenerationStatus =
  (typeof VideoGenerationStatus)[keyof typeof VideoGenerationStatus]

/** 生成任务失败所在阶段 */
export const VideoGenerationStage = {
  SCRIPT: 'script',
  VIDEO: 'video',
  COMPOSE: 'compose',
} as const
export type VideoGenerationStage = (typeof VideoGenerationStage)[keyof typeof VideoGenerationStage]

/** 定向优化只修改指定的文本字段，补充素材沿用独立的上传接口。 */
export const VideoRevisionTarget = { SCRIPT: 'script', CAMERA: 'camera' } as const
export type VideoRevisionTarget = (typeof VideoRevisionTarget)[keyof typeof VideoRevisionTarget]

/** 画幅 */
export const VideoAspectRatio = {
  PORTRAIT: '9:16',
  LANDSCAPE: '16:9',
  SQUARE: '1:1',
} as const
export type VideoAspectRatio = (typeof VideoAspectRatio)[keyof typeof VideoAspectRatio]

/** 成片来源 */
export const VideoRenderSource = {
  /** 由生成任务渲染 */
  GENERATED: 'generated',
  /** 用户上传 */
  UPLOADED: 'uploaded',
} as const
export type VideoRenderSource = (typeof VideoRenderSource)[keyof typeof VideoRenderSource]

/** 评分维度 */
export const RatingCriterionKey = {
  HOOK: 'hook',
  SCRIPT: 'script',
  VISUAL: 'visual',
  AUDIO: 'audio',
  PACING: 'pacing',
} as const
export type RatingCriterionKey = (typeof RatingCriterionKey)[keyof typeof RatingCriterionKey]

/** 人工发布登记的平台 */
export const PublishPlatform = {
  DOUYIN: 'douyin',
  OTHER: 'other',
} as const
export type PublishPlatform = (typeof PublishPlatform)[keyof typeof PublishPlatform]

/** 人工发布登记的投放位置 */
export const PublishPlacement = {
  DOUYIN_FEED: 'douyin-feed',
  DOUYIN_STORY: 'douyin-story',
  OTHER: 'other',
} as const
export type PublishPlacement = (typeof PublishPlacement)[keyof typeof PublishPlacement]

/** 目标市场：中国通用或按 ISO 3166-1 两位国家 / 地区代码（小写） */
export const PublishMarket = {
  /** 不限定国家或地区 */
  GLOBAL: 'global',
  CN: 'cn',
} as const
export type PublishMarket = (typeof PublishMarket)[keyof typeof PublishMarket]

/** 字幕、口播与标题使用的输出语言 */
export const OutputLanguage = {
  ZH_CN: 'zh-CN',
  EN: 'en',
} as const
export type OutputLanguage = (typeof OutputLanguage)[keyof typeof OutputLanguage]
