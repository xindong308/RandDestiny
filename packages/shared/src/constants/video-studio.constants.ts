/**
 * @file 视频工作室常量
 * @description 生成参数范围、画幅像素、输入长度上限（含发布文案、Hashtag 与创作依据）、上传限制（成片时长上限 300 秒、单镜头生成仍受 HappyWan 2–45 秒限制）、视频分析的标签与分镜数量范围，评分维度说明与预置标签，角色设定图的修改意见与历史版本上限、参考图数量上限，以及画面风格的预设；前后端共用同一份取值。
 */
import { RatingCriterionKey, VideoAspectRatio } from '../enums/video-studio.enum'

export const VIDEO_DURATION_MIN_SEC = 2
/** 成片总时长上限（单条 3–5 分钟短片）；单镜头生成上限仍为 HappyWan 节点的 45 秒 */
export const VIDEO_DURATION_MAX_SEC = 300
export const VIDEO_DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300] as const
export const VIDEO_DEFAULT_DURATION_SEC = 180

/** 单镜头素材生成的时长上限（HappyWan 节点 2–45 秒） */
export const VIDEO_CLIP_MAX_SEC = 45

/** 各画幅的渲染像素 */
export const VIDEO_ASPECT_DIMENSIONS: Record<VideoAspectRatio, { width: number; height: number }> =
  {
    [VideoAspectRatio.PORTRAIT]: { width: 720, height: 1280 },
    [VideoAspectRatio.LANDSCAPE]: { width: 1280, height: 720 },
    [VideoAspectRatio.SQUARE]: { width: 720, height: 720 },
  }

export const VIDEO_MAX_INPUT_TEXT = 2000
/** 用户自备剧本的长度上限（约 1 万字，足够 5 分钟短片的多场景剧本） */
export const VIDEO_MAX_USER_SCRIPT = 20000
export const VIDEO_MAX_TITLE = 60
export const VIDEO_MAX_SCRIPT = 6000
export const VIDEO_MAX_SHOT_VISUAL = 500
export const VIDEO_MAX_CAPTION = 84
/** 短剧成片最多 24 个镜头（5 分钟按平均 8–12 秒/镜头） */
export const VIDEO_MAX_SHOTS = 24
export const VIDEO_MAX_PROMPT = 4000
export const VIDEO_MAX_NEGATIVE_PROMPT = 2000
export const VIDEO_MAX_IMAGE_DESCRIPTION = 2000
export const VIDEO_MAX_REVISION_NOTE = 1000
/** 可一次选中多条完整的审核意见，保留原有整稿重写的长度限制。 */
export const VIDEO_MAX_TARGETED_REVISION_NOTE = 4000
/** 发布文案（发布到平台时填写的视频描述）长度上限，取 TikTok 描述上限 */
export const VIDEO_MAX_PUBLISH_COPY = 2200
/** 推荐 Hashtag 数量上限 */
export const VIDEO_MAX_HASHTAGS = 15
/** 创作依据中采用的开场钩子与创作思路的长度上限 */
export const VIDEO_MAX_HOOK_PATTERN = 300
export const VIDEO_MAX_CREATIVE_RATIONALE = 1000
/** 创作依据中引用编号（如 P1、T1、K1）的数量上限 */
export const VIDEO_MAX_CREATIVE_REFS = 20
/** 上传成片的标题与主题长度上限 */
export const VIDEO_MAX_RENDER_META = 120
/** 视频分析时填写的关注点长度上限 */
export const VIDEO_ANALYSIS_MAX_NOTE = 1000

/** 视频分析归纳的中文内容标签数量与长度范围 */
export const VIDEO_ANALYSIS_TAGS_MIN = 10
export const VIDEO_ANALYSIS_TAGS_MAX = 20
export const VIDEO_ANALYSIS_TAG_MAX_LENGTH = 20

/** 视频分析中剧本结构段落与分镜镜头的数量上限 */
export const VIDEO_ANALYSIS_MAX_SEGMENTS = 30
export const VIDEO_ANALYSIS_MAX_SHOTS = 60

/** 参考图片上限；前端会先压缩超过上限的照片 */
export const VIDEO_MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const VIDEO_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

/** 上传成片的上限与格式 */
export const VIDEO_MAX_UPLOAD_BYTES = 100 * 1024 * 1024
export const VIDEO_UPLOAD_MIME_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const

export interface RatingCriterion {
  key: RatingCriterionKey
  label: string
  description: string
}

/** 5 个评分维度，每项 1–5 分，不计算总分 */
export const RATING_CRITERIA: readonly RatingCriterion[] = [
  {
    key: RatingCriterionKey.HOOK,
    label: '开头吸引力',
    description: '前 3 秒是否抓人，开头钩子是否清楚',
  },
  {
    key: RatingCriterionKey.SCRIPT,
    label: '剧情与台词',
    description: '情节是否自洽有张力，台词是否自然贴合人设',
  },
  {
    key: RatingCriterionKey.VISUAL,
    label: '画面与字幕',
    description: '画面是否切题清晰，字幕是否准确易读',
  },
  {
    key: RatingCriterionKey.AUDIO,
    label: '配音与声音',
    description: '配音是否自然，背景音乐与音量是否合适',
  },
  {
    key: RatingCriterionKey.PACING,
    label: '节奏与时长',
    description: '节奏是否拖沓或过快，总时长是否合适',
  },
]

/** 各维度的预置标签，评分时也可以填写自定义标签 */
export const RATING_TAGS: Record<RatingCriterionKey, readonly string[]> = {
  [RatingCriterionKey.HOOK]: ['开头太慢', '钩子不清楚', '开头很抓人'],
  [RatingCriterionKey.SCRIPT]: ['剧情拖沓', '人设崩了', '台词生硬', '反转有力'],
  [RatingCriterionKey.VISUAL]: ['画面跑题', '画质差', '字幕错误', '字幕难读', '画面精美'],
  [RatingCriterionKey.AUDIO]: ['配音机械', '语速不当', '背景音乐抢声', '音量不稳', '声音舒服'],
  [RatingCriterionKey.PACING]: ['节奏拖沓', '节奏太快', '时长过长', '时长过短', '节奏刚好'],
}

export const RATING_MIN_SCORE = 1
export const RATING_MAX_SCORE = 5
export const RATING_MAX_TAG_LENGTH = 32
export const RATING_MAX_TAGS = 20
export const RATING_MAX_COMMENT = 2000
export const RATING_MAX_RATER_ID = 64
export const RATING_DEFAULT_RATER_ID = 'local-user'
export const RATING_SUMMARY_DEFAULT_LIMIT = 500
export const RATING_SUMMARY_MAX_LIMIT = 1000

/** 每个生成任务可上传的参考图上限（不含首帧图与角色设定图） */
export const VIDEO_MAX_REFERENCE_IMAGES = 6
/** 每个分镜可拥有的分镜参考图/首帧上限（首帧最多 1 张，合计不超过该值） */
export const VIDEO_MAX_SHOT_REFERENCES = 3
/** 角色设定图生成时附带的修改意见上限 */
export const PRODUCT_VIEW_MAX_NOTE = 500
/** 角色设定图接口返回的历史版本上限 */
export const PRODUCT_VIEW_HISTORY_LIMIT = 60

/** 画面风格的长度上限；可选预设，也可以手动填写 */
export const VIDEO_MAX_STYLE = 60

/** 风格预设：label 即提交与保存的取值，hint 写进脚本提示词，帮助 Agent 理解该风格 */
export interface VideoStylePreset {
  label: string
  hint: string
}

/** 画面风格预设：决定镜头、光线、色调与质感，主要影响分段画面与视频提示词 */
export const VIDEO_VISUAL_STYLE_PRESETS: readonly VideoStylePreset[] = [
  {
    label: '自然写实',
    hint: 'natural realistic footage, natural light, everyday real environment',
  },
  {
    label: '商业棚拍',
    hint: 'commercial studio shot, clean backdrop, refined lighting, clear material texture',
  },
  {
    label: '电影叙事',
    hint: 'cinematic storytelling, designed composition, dramatic light and shadow, depth of field',
  },
  {
    label: '纪实摄影',
    hint: 'documentary photography, authentic on-site feel, restrained grading, real workplace',
  },
  {
    label: '三维渲染',
    hint: '3D rendered look, clear structure, clean product model, studio light',
  },
  { label: '二维插画/动漫', hint: '2D illustration or anime style, flat colors, clean line art' },
  {
    label: '创意超现实',
    hint: 'creative surreal look, floating objects, exaggerated scale, fantastical environment',
  },
  { label: '真实实拍', hint: 'realistic handheld footage, natural light, authentic UGC look' },
  {
    label: '电影感',
    hint: 'cinematic lighting, shallow depth of field, smooth camera moves, film grade',
  },
  {
    label: '极简干净',
    hint: 'minimalist clean background, soft even lighting, product-focused composition',
  },
  { label: '明亮清新', hint: 'bright airy palette, high key lighting, fresh and vibrant colors' },
  { label: '暗调质感', hint: 'low key moody lighting, rich contrast, premium texture' },
  {
    label: '科技感',
    hint: 'futuristic tech style, cool blue tones, sleek reflections, dynamic light trails',
  },
  { label: '温馨生活', hint: 'warm cozy home atmosphere, golden hour light, lifestyle scenes' },
  {
    label: '工业硬核',
    hint: 'industrial setting, metallic textures, strong directional light, macro details',
  },
]

/** 按取值查找风格预设；手动填写的风格返回 undefined */
export function findVideoStylePreset(
  presets: readonly VideoStylePreset[],
  value: string,
): VideoStylePreset | undefined {
  return presets.find(preset => preset.label === value)
}
