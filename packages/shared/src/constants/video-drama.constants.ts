/**
 * @file 短剧视频预设常量
 * @description 短剧题材预设元数据（名称、用途、剧情节拍结构、最低素材要求、默认情绪基调与画面风格、建议时长区间、默认结尾引导）、情绪基调、叙事人称、叙事节奏与结尾引导的中文名与提示词说明；脚本提示词、前端表单与后端校验共用。
 */
import {
  DramaEndingCtaId,
  DramaGenreId,
  DramaMood,
  DramaNarrativePerson,
  DramaPace,
} from '../enums/video-drama.enum'

/** 短剧预设下核心冲突一句话的长度上限 */
export const VIDEO_MAX_DRAMA_CONFLICT = 300
/** 短剧角色数量上限（每个生成任务的出场角色） */
export const VIDEO_MAX_DRAMA_CHARACTERS = 6
/** 角色名称与人设描述的长度上限 */
export const VIDEO_MAX_CHARACTER_NAME = 40
export const VIDEO_MAX_CHARACTER_PERSONA = 600
/** 短剧预设下推荐 Hashtag 的数量范围 */
export const VIDEO_DRAMA_HASHTAGS = { min: 3, max: 6 } as const

export interface VideoDramaGenre {
  id: DramaGenreId
  label: string
  /** 一句话用途说明 */
  purpose: string
  /** 是否为首屏快捷卡片 */
  quick: boolean
  /** 固定剧情节拍，脚本按顺序组织段落；首拍必须是 3 秒内钩子 */
  structure: readonly string[]
  /** 最低素材要求（输入文案或参考图中至少要有什么） */
  materials: string
  defaultMood: DramaMood
  /** 默认画面风格，取 VIDEO_VISUAL_STYLE_PRESETS 中的名称 */
  defaultVisualStyle: string
  /** 建议成片时长区间（秒），不等于单次模型生成时长 */
  durationRange: readonly [number, number]
  defaultCtaId: DramaEndingCtaId
}

const SUSPENSE = DramaMood.SUSPENSE
const HUMOR = DramaMood.HUMOR
const WARM = DramaMood.HEARTWARMING

export const VIDEO_DRAMA_GENRES: readonly VideoDramaGenre[] = [
  {
    id: DramaGenreId.URBAN_ROMANCE,
    label: '都市情感',
    purpose: '恋爱中的误会、试探与和解，情绪共鸣带互动',
    quick: true,
    structure: [
      '3 秒钩子（误会/巧合瞬间）',
      '人物关系铺垫',
      '冲突升级',
      '情感反转',
      '和解或留悬念',
    ],
    materials: '主角两人的人设、关系与核心冲突',
    defaultMood: WARM,
    defaultVisualStyle: '电影感',
    durationRange: [60, 300],
    defaultCtaId: DramaEndingCtaId.COMMENT,
  },
  {
    id: DramaGenreId.WORKPLACE_REVENGE,
    label: '职场逆袭',
    purpose: '小人物被看轻后凭实力打脸，爽点驱动完播',
    quick: true,
    structure: ['3 秒钩子（被刁难/羞辱）', '反派施压', '主角蓄力', '反转打脸', '地位反转收尾'],
    materials: '主角与反派的人设、职场冲突事件',
    defaultMood: DramaMood.RELIEF,
    defaultVisualStyle: '自然写实',
    durationRange: [60, 240],
    defaultCtaId: DramaEndingCtaId.FOLLOW,
  },
  {
    id: DramaGenreId.SUSPENSE_TWIST,
    label: '悬疑反转',
    purpose: '谜题铺陈、细节伏笔、结尾揭底反转',
    quick: true,
    structure: ['3 秒钩子（异常现象）', '线索铺陈', '误导方向', '关键反转', '真相揭示'],
    materials: '谜题设定、真相与误导线索',
    defaultMood: SUSPENSE,
    defaultVisualStyle: '电影叙事',
    durationRange: [60, 300],
    defaultCtaId: DramaEndingCtaId.COMMENT,
  },
  {
    id: DramaGenreId.FAMILY_DRAMA,
    label: '家庭伦理',
    purpose: '亲情冲突、代际矛盾与和解，引发讨论',
    quick: false,
    structure: ['3 秒钩子（家庭冲突现场）', '矛盾背景', '双方立场', '情感转折', '和解或反思'],
    materials: '家庭成员人设、核心矛盾',
    defaultMood: WARM,
    defaultVisualStyle: '温馨生活',
    durationRange: [60, 240],
    defaultCtaId: DramaEndingCtaId.COMMENT,
  },
  {
    id: DramaGenreId.COMEDY_SKIT,
    label: '搞笑段子',
    purpose: '夸张误会与包袱反转，轻量高频更新',
    quick: true,
    structure: ['3 秒钩子（反常行为）', '误会建立', '包袱叠加', '反转揭底', '收尾梗'],
    materials: '笑点设定、人物关系',
    defaultMood: HUMOR,
    defaultVisualStyle: '明亮清新',
    durationRange: [30, 120],
    defaultCtaId: DramaEndingCtaId.LIKE_COLLECT,
  },
  {
    id: DramaGenreId.CAMPUS_STORY,
    label: '校园故事',
    purpose: '同学、师生间的青春成长与温暖瞬间',
    quick: false,
    structure: ['3 秒钩子（校园冲突/巧合）', '人物铺垫', '事件展开', '情感转折', '成长收尾'],
    materials: '学生角色人设、校园事件',
    defaultMood: WARM,
    defaultVisualStyle: '明亮清新',
    durationRange: [60, 300],
    defaultCtaId: DramaEndingCtaId.COMMENT,
  },
  {
    id: DramaGenreId.TIME_TRAVEL_SYSTEM,
    label: '穿越系统流',
    purpose: '金手指、系统任务与爽点循环，单集内完成一次爽点兑现',
    quick: false,
    structure: ['3 秒钩子（穿越/系统激活）', '规则说明', '任务推进', '爽点兑现', '收束留回味'],
    materials: '主角人设、系统规则',
    defaultMood: DramaMood.INSPIRING,
    defaultVisualStyle: '创意超现实',
    durationRange: [90, 300],
    defaultCtaId: DramaEndingCtaId.COMMENT,
  },
  {
    id: DramaGenreId.HEARTWARMING,
    label: '暖心正能量',
    purpose: '善意循环与社会温情，引导分享传播',
    quick: false,
    structure: ['3 秒钩子（善举瞬间）', '善意铺垫', '传递过程', '回响出现', '温暖收尾'],
    materials: '善举事件、相关人物',
    defaultMood: WARM,
    defaultVisualStyle: '温馨生活',
    durationRange: [60, 180],
    defaultCtaId: DramaEndingCtaId.SHARE,
  },
]

export interface VideoDramaOptionLabel<T extends string> {
  id: T
  label: string
  /** 写进脚本提示词，说明该选项如何影响脚本与分镜 */
  hint: string
}

export const VIDEO_DRAMA_MOODS: readonly VideoDramaOptionLabel<DramaMood>[] = [
  { id: SUSPENSE, label: '悬念', hint: '信息克制、逐步抛出疑问，镜头留白制造不安' },
  { id: DramaMood.RELIEF, label: '爽感', hint: '压抑铺垫充分、反转干脆，打脸瞬间给足情绪释放' },
  { id: WARM, label: '温暖', hint: '生活化细节、柔和光线，情绪在结尾收拢' },
  { id: HUMOR, label: '搞笑', hint: '夸张但不尴尬的表演与台词，包袱节奏密集' },
  { id: DramaMood.TENSE, label: '紧张', hint: '短镜头、快切换、压迫式配乐提示' },
  { id: DramaMood.INSPIRING, label: '热血', hint: '目标感强，画面与台词逐步升温到爆发点' },
]

export const VIDEO_DRAMA_NARRATIVE_PERSONS: readonly VideoDramaOptionLabel<DramaNarrativePerson>[] =
  [
    { id: DramaNarrativePerson.FIRST, label: '第一人称', hint: '主角视角旁白与内心独白，代入感强' },
    { id: DramaNarrativePerson.THIRD, label: '第三人称', hint: '旁观视角叙述，方便多角色场景切换' },
  ]

export const VIDEO_DRAMA_PACES: readonly VideoDramaOptionLabel<DramaPace>[] = [
  { id: DramaPace.SLOW, label: '舒缓', hint: '镜头较长、情绪铺垫充分，适合情感类' },
  { id: DramaPace.MODERATE, label: '适中', hint: '铺垫与推进均衡，大多数题材的默认节奏' },
  { id: DramaPace.FAST, label: '紧凑', hint: '镜头短、切换快、台词密度高，适合悬疑与爽点' },
]

export const VIDEO_DRAMA_ENDING_CTAS: readonly VideoDramaOptionLabel<DramaEndingCtaId>[] = [
  { id: DramaEndingCtaId.FOLLOW, label: '引导关注', hint: '结尾提示关注创作者' },
  { id: DramaEndingCtaId.COMMENT, label: '引导评论', hint: '结尾抛出讨论问题，引导观众站队或猜测' },
  { id: DramaEndingCtaId.LIKE_COLLECT, label: '点赞收藏', hint: '结尾轻引导点赞收藏，语气不做作' },
  { id: DramaEndingCtaId.SHARE, label: '引导分享', hint: '结尾引导分享给身边的人，情绪落点在共鸣' },
]

export function findVideoDramaGenre(id: string): VideoDramaGenre | undefined {
  return VIDEO_DRAMA_GENRES.find(genre => genre.id === id)
}
