/**
 * @file 视频脚本校验材料
 * @description 组织素材描述、视觉核验结果、剧本与分镜（含场景、出场角色与台词）等审核依据，引导 Bot 定位素材、剧本和运镜缺口，给出可操作的补充意见。
 */
import {
  type OutputLanguage,
  type VideoAspectRatio,
  type VideoCharacter,
  type VideoCreativeBasis,
  VideoClipGuideMode,
  VideoClipSplitMode,
  type VideoDramaOptions,
  type VideoShot,
  VIDEO_DRAMA_ENDING_CTAS,
} from '@knowframe/shared'
import { requireOutputLanguage } from './script-prompt'
import { MISSING_MARK, requireDramaGenre } from './script-drama-prompt'

export interface ScriptReviewMaterialInput {
  assetEvidence?: string
  guideMode?: VideoClipGuideMode
  splitMode?: VideoClipSplitMode
  clipAudio?: boolean
  inputText: string | null
  /** 用户自备的剧本；为空表示由 Agent 创作 */
  userScript?: string | null
  hasImage: boolean
  imageDescription: string | null
  durationSec: number
  aspectRatio: VideoAspectRatio
  outputLanguage: OutputLanguage
  visualStyle?: string | null
  title: string | null
  script: string
  shots: readonly VideoShot[]
  videoPrompt: string | null
  negativePrompt: string | null
  publishCopy: string | null
  hashtags: readonly string[]
  creativeBasis: VideoCreativeBasis | null
  /** 成片是否烧录字幕；未提供视为开启 */
  captionsEnabled?: boolean
  /** 短剧配置；自由创作为空 */
  drama?: VideoDramaOptions | null
  /** 剧情角色列表 */
  characters?: readonly VideoCharacter[]
}

const formatSec = (value: number): string => `${Math.round(value * 10) / 10}`

function creativeBasisLines(basis: VideoCreativeBasis | null): string[] {
  if (!basis) return ['（无）']
  return [
    `- 开场钩子模式：${basis.hookPattern || '（空）'}`,
    `- 创作思路：${basis.rationale || '（空）'}`,
  ]
}

/** 短剧任务的校验依据：题材节拍、结尾引导、角色列表与核心冲突 */
function dramaLines(
  drama: VideoDramaOptions | null | undefined,
  characters: readonly VideoCharacter[] | undefined,
): string[] {
  if (!drama) return []
  const genre = requireDramaGenre(drama.genreId)
  const cta = VIDEO_DRAMA_ENDING_CTAS.find(item => item.id === drama.ctaId)
  return [
    '',
    '## 短剧题材',
    `- 题材：${genre.label}（${genre.purpose}）`,
    `- 剧情节拍：${genre.structure.join(' → ')}`,
    `- 结尾引导：${cta?.label ?? drama.ctaId}`,
    `- 核心冲突：${drama.coreConflict ?? '未指定（由脚本自拟）'}`,
    ...(characters && characters.length > 0
      ? [`- 角色列表：${characters.map(c => `${c.name}（${c.persona}）`).join('；')}`]
      : ['- 角色列表：无（脚本未定义角色或由脚本自拟）']),
  ]
}

function dramaChecks(drama: VideoDramaOptions | null | undefined): string[] {
  if (!drama) return []
  return [
    '- 检查剧本是否按短剧题材的剧情节拍顺序展开，第一个分段是否为 3 秒内的钩子，最后一个分段的台词/字幕与发布文案结尾是否表达了指定的结尾引导。',
    '- 检查人物一致性：同一角色在各分段的身份、服装、发型描述是否一致；shots[].characterNames 是否与角色列表对应；反转是否有前置伏笔。',
    `- 检查关键设定是否有出处；缺失的内容应写成“${MISSING_MARK}…]”而不是编造，出现“${MISSING_MARK}”占位时在问题中提示需要补充的设定。`,
  ]
}

export function buildScriptReviewMaterial(input: ScriptReviewMaterialInput): string {
  const language = requireOutputLanguage(input.outputLanguage)
  const captionsOff = input.captionsEnabled === false
  const shots = input.shots.map((shot, index) => {
    const scene = 'scene' in shot && shot.scene ? `／场景：${shot.scene}` : ''
    const cast =
      'characterNames' in shot && shot.characterNames && shot.characterNames.length > 0
        ? `／出场：${shot.characterNames.join('、')}`
        : ''
    const dialogue = 'dialogue' in shot && shot.dialogue ? `／台词：${shot.dialogue}` : ''
    return `- [S${index + 1}] ${formatSec(shot.startSec)}–${formatSec(shot.endSec)}s 画面：${shot.visual || '（空）'}${scene}${cast}${dialogue}／字幕：${shot.caption || '（空）'}`
  })

  return [
    '# 待审：视频工作室生成的短剧脚本',
    '',
    '## 制作要求',
    `- 输出语言：${language.label}（${language.id}）`,
    `- 时长：${input.durationSec} 秒；画幅：${input.aspectRatio}`,
    `- 画面风格：${input.visualStyle || '未指定'}`,
    `- 剧本来源：${input.userScript ? '用户自备剧本（只做分镜化，不得改动剧情）' : '由 Agent 按创作想法生成'}`,
    ...(captionsOff ? ['- 字幕：成片不烧录字幕，分段字幕只供审核参考'] : []),
    ...dramaLines(input.drama, input.characters),
    '',
    '## 用户素材',
    input.inputText ? input.inputText : '（没有文案，只提供了参考图片）',
    ...(input.hasImage ? ['', `参考图片描述：${input.imageDescription || '（无）'}`] : []),
    ...(input.userScript ? ['', '## 用户剧本原文', input.userScript] : []),
    '',
    ...(input.assetEvidence
      ? [
          '## 生成前素材核查',
          input.assetEvidence,
          `生成方式：${input.splitMode === VideoClipSplitMode.SINGLE ? '整段一次生成' : '逐镜头生成'}；原生环境声：${input.clipAudio ? '开启' : '关闭'}。`,
          input.guideMode === VideoClipGuideMode.FIRST_FRAME
            ? '首帧优先：第一段只使用首帧图，后续段使用角色设定图和参考图。整段模式只有第一段。'
            : '参考图优先：首段可参考首帧，所有段使用角色设定图和参考图。设定图用于核对人物外观一致。',
        ]
      : [
          '## 脚本初审',
          '仅根据原始素材描述和剧本列出角色与场景需求。角色设定图和后续上传的图片将在生成前审核，暂不判断其实际画面。',
        ]),
    '',
    '## 标题',
    input.title ?? '（无）',
    '',
    '## 完整剧本',
    input.script,
    '',
    '## 分段',
    ...shots,
    '',
    '## 视频提示词',
    input.videoPrompt ?? '（无）',
    '',
    '## 负面提示词',
    input.negativePrompt || '（无）',
    '',
    '## 发布文案',
    input.publishCopy || '（无）',
    '',
    '## 推荐 Hashtag',
    input.hashtags.length > 0 ? input.hashtags.join(' ') : '（无）',
    '',
    '## 创作依据',
    ...creativeBasisLines(input.creativeBasis),
  ].join('\n')
}

/** 审核要求必须独立于待审内容，避免 Bot 按防注入规则忽略补充建议的要求。 */
export function buildScriptReviewGuidance(
  input: Pick<ScriptReviewMaterialInput, 'drama' | 'captionsEnabled'>,
): string {
  return [
    '## 校验要求',
    '- 分别分析素材、剧本和运镜。逐段对照现有素材、镜头时长、提示词和负面限制，指出冲突。不得把 AI 设定图当作实拍证明。',
    '- 每个具体缺口单列为 issue，type 使用“素材”“剧本”或“运镜”，description 写明缺什么、影响哪一段、用户如何补充或改写。需要补拍时说明主体、角度和动作；能通过改稿解决时给出可执行的替换建议。无缺口时不要凑数。',
    '- 区分用户必须提供的事实或素材与可由剧本改写解决的问题。剧情可以虚构，但不得擅自补造真实数据或真实品牌。',
    '- summary 用简短中文概括优先要补充的内容或已满足的条件，最多 100 字。不要重复列出各项分数。',
    '- 按给定的评分维度逐项评分，并检查剧本与成片描述是否符合题材节拍与结尾引导要求。',
    '- 使用用户自备剧本时，重点核对分镜是否忠实于原文：剧情走向、关键台词、人物关系与结局不得被改动；发现改写的偏差要单独列为 issue。',
    '- 检查 Hashtag 是否与剧情内容相关。',
    ...dramaChecks(input.drama),
    ...(input.captionsEnabled === false
      ? [
          '- 成片不烧录字幕：不要因字幕可读性、长度或位置扣分，重点检查每个分段的画面是否自明（人物、动作、冲突清楚），关键信息是否不依赖屏幕文字。',
        ]
      : []),
    '- 问题的 ref 使用分段编号（如 S1）或栏目名（如“素材”“运镜”）；整体性问题 ref 填 null。',
  ].join('\n')
}
