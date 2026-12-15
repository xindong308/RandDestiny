/**
 * @file 短剧视频预设枚举
 * @description 定义抖音剧情短剧的题材预设（8 个题材）、情绪基调、叙事人称与结尾引导动作；替代原外贸预设枚举，供脚本提示词、表单选项与落库校验共用。
 */

/** 短剧题材预设 */
export const DramaGenreId = {
  /** 都市情感：恋爱、误会、和解 */
  URBAN_ROMANCE: 'urban_romance',
  /** 职场逆袭：小人物成长、打脸反转 */
  WORKPLACE_REVENGE: 'workplace_revenge',
  /** 悬疑反转：谜题铺陈、结尾揭底 */
  SUSPENSE_TWIST: 'suspense_twist',
  /** 家庭伦理：亲情冲突与和解 */
  FAMILY_DRAMA: 'family_drama',
  /** 搞笑段子：夸张冲突、包袱反转 */
  COMEDY_SKIT: 'comedy_skit',
  /** 校园故事：同学、师生、青春成长 */
  CAMPUS_STORY: 'campus_story',
  /** 穿越系统流：金手指、任务、爽点循环 */
  TIME_TRAVEL_SYSTEM: 'time_travel_system',
  /** 暖心正能量：善意循环、社会温情 */
  HEARTWARMING: 'heartwarming',
} as const
export type DramaGenreId = (typeof DramaGenreId)[keyof typeof DramaGenreId]

/** 情绪基调：影响台词风格与镜头氛围 */
export const DramaMood = {
  SUSPENSE: 'suspense',
  RELIEF: 'relief',
  HEARTWARMING: 'heartwarming',
  HUMOR: 'humor',
  TENSE: 'tense',
  INSPIRING: 'inspiring',
} as const
export type DramaMood = (typeof DramaMood)[keyof typeof DramaMood]

/** 叙事人称 */
export const DramaNarrativePerson = {
  FIRST: 'first',
  THIRD: 'third',
} as const
export type DramaNarrativePerson = (typeof DramaNarrativePerson)[keyof typeof DramaNarrativePerson]

/** 叙事节奏 */
export const DramaPace = {
  SLOW: 'slow',
  MODERATE: 'moderate',
  FAST: 'fast',
} as const
export type DramaPace = (typeof DramaPace)[keyof typeof DramaPace]

/** 结尾处理：一条短片只选一个；单条成片，不设连集引导 */
export const DramaEndingCtaId = {
  /** 引导关注账号 */
  FOLLOW: 'follow',
  /** 引导评论互动 */
  COMMENT: 'comment',
  /** 引导点赞收藏 */
  LIKE_COLLECT: 'like_collect',
  /** 引导分享传递 */
  SHARE: 'share',
} as const
export type DramaEndingCtaId = (typeof DramaEndingCtaId)[keyof typeof DramaEndingCtaId]
