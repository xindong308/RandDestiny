/**
 * @file 人工发布登记的平台画像
 * @description 视频工作室使用的人工发布登记平台（抖音为主）、投放位置、目标市场、受众画像与输出语言数据，以及投放位置到爆款内容版位的映射；前端用于表单选项与提示，后端用于校验和拼装脚本提示词。成片由用户手动上传到平台，此处数据只用于脚本创作参考与登记归类。
 */
import type {
  OutputLanguage,
  PublishMarket,
  PublishPlacement,
  PublishPlatform,
  VideoAspectRatio,
} from '../enums/video-studio.enum'

export const PUBLISH_PROFILES_VERIFIED_AT = '2026-12-14'

export interface SourceReference {
  title: string
  url: string
}

export interface PublishPlatformProfile {
  id: PublishPlatform
  label: string
}

export interface PlacementHabits {
  hook: string
  pacing: string
  captions: string
  audio: string
  safeZone: string
  cta: string
  avoid: string
}

export interface PublishPlacementProfile {
  id: PublishPlacement
  platformId: PublishPlatform
  label: string
  recommended: { durationSec: number; aspectRatio: VideoAspectRatio }
  officialSpec: string
  habits: PlacementHabits
  sources: SourceReference[]
}

export interface PublishMarketProfile {
  id: PublishMarket
  label: string
}

export interface AudienceProfile {
  summary: string
  demographics: string
  interests: string
  tone: string
  culturalNotes: string
  sources: SourceReference[]
}

export interface OutputLanguageProfile {
  id: OutputLanguage
  label: string
  /** 中日韩文字按字计长度，其余语言按字符计 */
  cjk: boolean
}

export const DEFAULT_PUBLISH_PLACEMENT: PublishPlacement = 'douyin-feed'
export const DEFAULT_PUBLISH_MARKET: PublishMarket = 'cn'
export const DEFAULT_OUTPUT_LANGUAGE: OutputLanguage = 'zh-CN'

export const PUBLISH_PLATFORMS: readonly PublishPlatformProfile[] = [
  { id: 'douyin', label: '抖音' },
  { id: 'other', label: '其他平台' },
]

export const PUBLISH_PLACEMENTS: readonly PublishPlacementProfile[] = [
  {
    id: 'douyin-feed',
    platformId: 'douyin',
    label: '抖音信息流（推荐页）',
    recommended: { durationSec: 90, aspectRatio: '9:16' },
    officialSpec: '推荐 9:16 竖屏 1080×1920，MP4（H.264 + AAC）最佳；单条视频时长上限 15 分钟。',
    habits: {
      hook: '前 3 秒必须抛出冲突画面或悬念台词，直接从剧情最强瞬间切入，不要日常铺垫开场。',
      pacing: '按 30–60 秒一个情绪节拍推进；中段保持每 8–12 秒一次镜头信息更新。',
      captions:
        '对白字幕居中偏下但避开进度条与互动栏，关键词可用大字强调；台词密度高时逐句上字幕。',
      audio: '原生对白是短剧核心，环境声与配乐为情绪服务不压人声；卡点转场可增强爽感。',
      safeZone: '主体与关键字幕放在画面中部安全区，避开右侧点赞评论栏、底部文案区与顶部搜索栏。',
      cta: '结尾 3 秒内用剧情收束或一句台词引导关注/评论，避免生硬口播。',
      avoid: '避免横屏黑边、开场 Logo、长镜头无信息推进、台词与画面情绪割裂或依赖平台外梗。',
    },
    sources: [
      {
        title: '抖音创作者中心 - 发布规范与视频规格',
        url: 'https://creator.douyin.com/',
      },
    ],
  },
  {
    id: 'douyin-story',
    platformId: 'douyin',
    label: '抖音日常（朋友/关注页轻量动态）',
    recommended: { durationSec: 60, aspectRatio: '9:16' },
    officialSpec: '9:16 竖屏竖屏短视频，适合花絮、预告与日常互动内容。',
    habits: {
      hook: '首帧即给出本期看点，像日常分享而非正片。',
      pacing: '单一场景或单一情绪点，轻量快速，不做多线叙事。',
      captions: '简短口语字幕，字号清晰，位置居中偏上。',
      audio: '轻快配乐或直白口播，保留环境声增加真实感。',
      safeZone: '避开顶部输入框与底部互动区，内容放在中部。',
      cta: '轻引导评论或看正片，语气随和。',
      avoid: '避免正片直接搬运、密集字幕与复杂转场。',
    },
    sources: [
      {
        title: '抖音创作者中心 - 发布规范与视频规格',
        url: 'https://creator.douyin.com/',
      },
    ],
  },
  {
    id: 'other',
    platformId: 'other',
    label: '其他平台（快手/视频号/小红书等）',
    recommended: { durationSec: 90, aspectRatio: '9:16' },
    officialSpec: '按各平台竖屏短视频通用规范：9:16、MP4、单文件建议 ≤500 MB。',
    habits: {
      hook: '按目标平台习惯本地化开头，通用原则仍是 3 秒内给出看点。',
      pacing: '以竖屏短剧节奏为基底，发布前按平台热门内容微调节奏与时长。',
      captions: '通用安全区：中部主体 + 避开四边 UI。',
      audio: '对白清晰优先，配乐按平台风格调整。',
      safeZone: '通用竖屏安全区，发布前预览确认。',
      cta: '按平台习惯引导（关注/评论/收藏）。',
      avoid: '避免带其他平台水印直接搬运。',
    },
    sources: [],
  },
]

export const PUBLISH_MARKETS: readonly PublishMarketProfile[] = [
  { id: 'cn', label: '中国大陆' },
  { id: 'global', label: '海外通用' },
]

/** 各平台的受众画像：cn 必填 */
export const PUBLISH_AUDIENCES: Record<
  PublishPlatform,
  { cn: AudienceProfile; global: AudienceProfile }
> = {
  douyin: {
    cn: {
      summary:
        '国内规模最大的短视频受众，剧情类内容消费主力为下沉市场与年轻女性群体，完播率与互动率是核心指标。',
      demographics:
        '覆盖全年龄段，短剧核心观众集中在 25–45 岁女性与三四线城市用户，晚间与通勤时段消费高峰明显。',
      interests: '逆袭打脸、情感纠葛、悬念反转、家庭伦理讨论、穿越金手指、暖心真实事件改编。',
      tone: '台词口语化、情绪直给、节奏快；人物立场鲜明，观众能快速站队。',
      culturalNotes:
        '贴近国内生活场景与热梗，避免敏感题材（暴力血腥、低俗擦边、违法违规情节），正能量收尾更利于过审与推荐。',
      sources: [
        {
          title: '抖音创作者中心 - 内容创作趋势',
          url: 'https://creator.douyin.com/',
        },
      ],
    },
    global: {
      summary: '海外版 TikTok 受众偏年轻，短剧偏好强节奏、强反转与清晰人设。',
      demographics: '以 18–34 岁移动端用户为主，晚间滑动时长集中。',
      interests: '快节奏爽点剧情、反转悬念、都市情感、校园故事。',
      tone: '直白有梗，情绪外化，人物关系一目了然。',
      culturalNotes: '跨市场发布时减少语言双关，靠画面与动作推进剧情。',
      sources: [],
    },
  },
  other: {
    cn: {
      summary: '其他国内平台的受众与抖音高度重叠，短剧内容通用，微调开头即可迁移。',
      demographics: '快手偏下沉市场，视频号偏中老年与熟人圈，小红书偏年轻女性。',
      interests: '与抖音重叠度高，额外偏好真实感与实用性。',
      tone: '平台调性略有差异：快手更接地气、视频号更温情、小红书更精致。',
      culturalNotes: '同一短剧可多平台分发，但需去除平台专属水印与梗。',
      sources: [],
    },
    global: {
      summary: '海外其他平台受众，短剧题材需本地化改编。',
      demographics: '平台差异大，按具体平台调研。',
      interests: '平台差异大。',
      tone: '按具体平台调整。',
      culturalNotes: '注意各平台内容合规要求。',
      sources: [],
    },
  },
}

export const OUTPUT_LANGUAGE_OPTIONS: readonly OutputLanguageProfile[] = [
  { id: 'zh-CN', label: '简体中文', cjk: true },
  { id: 'en', label: 'English', cjk: false },
]

export function findPublishPlacement(id: string): PublishPlacementProfile | undefined {
  return PUBLISH_PLACEMENTS.find(item => item.id === id)
}

export function findPublishPlatform(id: string): PublishPlatformProfile | undefined {
  return PUBLISH_PLATFORMS.find(item => item.id === id)
}

export function findPublishMarket(id: string): PublishMarketProfile | undefined {
  return PUBLISH_MARKETS.find(item => item.id === id)
}

export function findOutputLanguage(id: string): OutputLanguageProfile | undefined {
  return OUTPUT_LANGUAGE_OPTIONS.find(item => item.id === id)
}

/** 该平台在该市场的受众画像；没有该市场的数据时回退到平台的第一份画像 */
export function findAudience(
  platformId: PublishPlatform,
  marketId: PublishMarket,
): AudienceProfile {
  const audiences = PUBLISH_AUDIENCES[platformId]
  return audiences[marketId] ?? audiences.cn
}

/** 该平台是否收录了该市场专属的受众画像；为 false 时 findAudience 返回的是默认画像 */
export function hasMarketAudience(platformId: PublishPlatform, marketId: PublishMarket): boolean {
  return PUBLISH_AUDIENCES[platformId][marketId] !== undefined
}
