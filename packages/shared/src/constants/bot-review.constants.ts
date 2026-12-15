/**
 * @file bot 校验常量
 * @description 各校验对象的评分维度（key、名称与评分说明）、名称与结论展示文字；后端用于组织 bot 提示词并校验返回的维度，前端用于展示评分表。
 */
import { ScorecardSubject, ScorecardVerdict } from '../enums/bot-review.enum'

export interface ScorecardDimensionSpec {
  key: string
  label: string
  description: string
}

/** 每个维度 0–10 分；总分 0–100 由 bot 综合给出 */
export const SCORECARD_DIMENSIONS: Record<ScorecardSubject, readonly ScorecardDimensionSpec[]> = {
  [ScorecardSubject.VIDEO_ANALYSIS]: [
    { key: 'accuracy', label: '准确性', description: '分析是否与视频实际内容一致，没有臆测' },
    {
      key: 'completeness',
      label: '完整性',
      description: '是否覆盖开头钩子、结构、画面、声音、节奏',
    },
    { key: 'insight', label: '洞察深度', description: '是否说清楚为什么有效，而不只是描述' },
    { key: 'actionability', label: '可借鉴性', description: '可借鉴点是否具体，能直接用于制作' },
    { key: 'evidence', label: '证据充分', description: '结论是否有时间码或画面依据' },
  ],
  [ScorecardSubject.VIDEO_SCRIPT]: [
    {
      key: 'materials',
      label: '素材',
      description:
        '核对人物设定图、首帧与参考图能否支撑每段画面与人物外观。指出欠缺的角度、细节或实拍凭证及补拍要求，不推测未见内容。',
    },
    {
      key: 'script',
      label: '剧本',
      description:
        '检查前 3 秒钩子、剧情推进、叙事节奏、结尾处理、字幕与画面适配，指出不自然或不清楚的表述并给出可替换的写法。',
    },
    {
      key: 'camera',
      label: '运镜',
      description:
        '逐段核对景别、机位、运动方向和速度、主体动作、转场衔接与可用秒数。定位冲突或缺漏，给出可直接执行的替代镜头。',
    },
  ],
}

export const SCORECARD_SUBJECT_LABELS: Record<ScorecardSubject, string> = {
  [ScorecardSubject.VIDEO_ANALYSIS]: '视频分析',
  [ScorecardSubject.VIDEO_SCRIPT]: '视频脚本',
}

export const SCORECARD_VERDICT_LABELS: Record<ScorecardVerdict, string> = {
  [ScorecardVerdict.PASS]: '合格',
  [ScorecardVerdict.REVISE]: '需修改',
  [ScorecardVerdict.FAIL]: '不合格',
}

export const SCORECARD_MAX_SCORE = 100
export const SCORECARD_DIMENSION_MAX_SCORE = 10
