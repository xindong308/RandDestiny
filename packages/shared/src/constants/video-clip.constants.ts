/**
 * @file 镜头模型目录常量
 * @description 定义内置镜头生成模型条目、模型标识格式与展示名上限；自定义模型由模型设置维护，标识必须符合同一格式。
 */
import { VideoClipResolution } from '../enums/video-clip.enum'

/** 镜头模型标识格式：小写字母或数字开头，只含小写字母、数字与连字符 */
export const VIDEO_CLIP_MODEL_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,31}$/
/** 镜头模型标识长度上限 */
export const VIDEO_CLIP_MODEL_ID_MAX = 32
/** 镜头模型展示名长度上限 */
export const VIDEO_CLIP_MODEL_LABEL_MAX = 40
/** 一个模型最多声明的画质数量 */
export const VIDEO_CLIP_MODEL_RESOLUTIONS_MAX = 3
/** 内置默认镜头模型 */
export const DEFAULT_VIDEO_CLIP_MODEL = 'happywan'
/** 内置默认画质 */
export const DEFAULT_VIDEO_CLIP_RESOLUTION = VideoClipResolution.P720

/** 目录中的一个镜头模型条目 */
export interface VideoClipModelEntry {
  id: string
  label: string
  /** 该模型支持的画质；提交镜头生成时按此校验 */
  resolutions: readonly string[]
}

/** 内置镜头模型；自定义模型在设置中新增，标识不得与内置重复 */
export const BUILTIN_VIDEO_CLIP_MODELS: readonly VideoClipModelEntry[] = [
  { id: 'happywan', label: 'HappyWan', resolutions: Object.values(VideoClipResolution) },
  {
    id: 'happywan-prime',
    label: 'HappyWan Prime',
    resolutions: Object.values(VideoClipResolution),
  },
]

/** 内置镜头模型标识，用于判断条目是否可删除 */
export const BUILTIN_VIDEO_CLIP_MODEL_IDS: readonly string[] = BUILTIN_VIDEO_CLIP_MODELS.map(
  model => model.id,
)
