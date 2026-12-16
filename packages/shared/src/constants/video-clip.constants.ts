/**
 * @file 镜头模型常量
 * @description 定义镜头模型标识格式、展示名与能力字段的取值上限，以及默认画质；不包含任何内置模型。
 */
import { VideoClipResolution } from '../enums/video-clip.enum'

/** 镜头模型标识格式：小写字母或数字开头，只含小写字母、数字与连字符 */
export const VIDEO_CLIP_MODEL_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,31}$/
/** 镜头模型标识长度上限 */
export const VIDEO_CLIP_MODEL_ID_MAX = 32
/** 镜头模型展示名长度上限 */
export const VIDEO_CLIP_MODEL_LABEL_MAX = 80
/** 一个模型最多声明的画质数量 */
export const VIDEO_CLIP_MODEL_RESOLUTIONS_MAX = 3
/** 单次镜头生成时长的绝对下限与上限 */
export const VIDEO_MODEL_DURATION_MIN = 2
export const VIDEO_MODEL_DURATION_MAX = 45
/** 一个视频模型最多声明的参考图数量 */
export const VIDEO_MODEL_REFERENCE_IMAGES_MAX = 50
/** 默认画质；未配置默认模型时仍使用该画质作为展示值 */
export const DEFAULT_VIDEO_CLIP_RESOLUTION = VideoClipResolution.P720
