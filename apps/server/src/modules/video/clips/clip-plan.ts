/**
 * @file 镜头素材生成计划
 * @description 纯函数：按任务选择的生成方式把脚本映射为 HappyWan 的生成段（逐镜头：每个镜头一段；整段：所有镜头写成时间轴提示词一次生成，记为 WHOLE_VIDEO_SHOT_INDEX），并按引导方式给每段配图——第一段在首帧模式下只带首帧图（图生视频），参考图模式下带 [首帧图?, 角色设定图…, 参考图…]；其余段带 [角色设定图…, 参考图…]（参考图生视频）；逐镜头模式下镜头已有分镜首帧时优先作为该段首帧，分镜参考图作为该段补充参考图（任务级首帧/参考图按引导方式参与）。逐镜头模式按镜头的出场角色取对应设定图，出场角色缺失或未标注时带全部角色设定图；整段模式带全部角色设定图。用到参考图时在提示词开头说明 图1、图2… 各自的用途，编号与图片顺序一致（设定图只用于确定角色长相与服装，明确要求不要复刻其排版与背景）。字幕不参与素材缓存，超长镜头在提交付费请求前拒绝。开启原生声音时每段带 audio 并在提示词末尾要求与画面匹配的环境声、动作声（不要旁白与背景音乐），关闭时不写任何声音描述。字幕是否烧录只影响合成，不进入提示词与素材哈希，切换字幕开关时素材全部复用；画面中不要出现文字由脚本的负面提示词约束。
 */
import {
  VideoClipGuideMode,
  VideoClipSplitMode,
  type VideoAspectRatio,
  type VideoShot,
  WHOLE_VIDEO_SHOT_INDEX,
} from '@knowframe/shared'
import { BusinessException } from '@exceptions/business.exception'
import type { VideoGenImageRef, VideoGenInput } from '@integrations/video-gen/video-gen.port'

export type ClipImageRef = VideoGenImageRef

const MAX_SEGMENT_SEC = 45
const MIN_SEGMENT_SEC = 2
const MAX_DESCRIPTION = 12000
export const CLIP_AUDIO_PROMPT =
  '声音：生成与画面匹配的真实环境声和动作音效，不要旁白或人声解说，不要背景音乐。'

/** 由存储 key 与内容哈希组成快照中的图片；扩展名或哈希不合规时返回 null */
export function imageRefOf(storageKey: string, digest: string | null): ClipImageRef | null {
  const extension = storageKey.slice(storageKey.lastIndexOf('.') + 1)
  if (!digest || !/^[a-f0-9]{64}$/.test(digest)) return null
  if (extension !== 'png' && extension !== 'jpg' && extension !== 'webp') return null
  return { key: storageKey, sha256: digest, extension }
}

/** 单个分镜的分镜参考图：首帧（role=first_frame）作为该段首帧，参考图（role=reference）按创建时间正序 */
export interface ShotReferenceImages {
  firstFrame?: ClipImageRef
  references: ClipImageRef[]
}

export interface ClipPlanAssets {
  /** 已确认的角色设定图（键为角色名）；脚本没有产出角色时为空 */
  characterViews: Record<string, ClipImageRef>
  /** 人工上传的参考图，按上传时间正序 */
  references: ClipImageRef[]
  firstFrame?: ClipImageRef
  /** 逐镜头分镜参考图（键为镜头下标）；该镜头首帧作为该段首帧，参考图作为该段补充参考图 */
  shotImages?: Record<number, ShotReferenceImages>
}

export interface ClipPlanInput {
  shots: VideoShot[]
  videoPrompt: string
  negativePrompt: string | null
  aspectRatio: VideoAspectRatio
  splitMode: VideoClipSplitMode
  guideMode: VideoClipGuideMode
  /** 是否让模型生成画面原生声音 */
  audio: boolean
  /** 不提供时只校验时长与提示词，不配图（用于提交渲染前的预检） */
  assets?: ClipPlanAssets
}

export interface PlannedClip {
  /** 镜头序号；整段一次生成为 WHOLE_VIDEO_SHOT_INDEX */
  shotIndex: number
  input: VideoGenInput
}

type ReferenceRole = 'first' | 'character' | 'extra'

interface ReferenceImage {
  role: ReferenceRole
  characterName?: string
  ref: ClipImageRef
}

interface Segment {
  shotIndex: number
  durationSec: number
  body: string
}

function formatSec(value: number): string {
  return String(Math.round(value * 10) / 10)
}

function promptTail(input: ClipPlanInput): string[] {
  const negative = input.negativePrompt?.trim()
  return [
    input.videoPrompt.trim(),
    negative ? `Avoid: ${negative}` : '',
    input.audio ? CLIP_AUDIO_PROMPT : '',
  ]
}

function perShotSegments(input: ClipPlanInput): Segment[] {
  return input.shots.map((shot, index) => {
    const duration = shot.endSec - shot.startSec
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SEGMENT_SEC) {
      throw BusinessException.invalidState(
        'HappyWan 每个镜头必须大于 0 且不超过 45 秒，请先拆分镜头',
      )
    }
    return {
      shotIndex: index,
      durationSec: Math.max(MIN_SEGMENT_SEC, Math.ceil(duration)),
      body: [shot.visual.trim(), ...promptTail(input)].filter(Boolean).join('\n'),
    }
  })
}

function singleSegment(input: ClipPlanInput): Segment {
  const first = input.shots[0] as VideoShot
  const last = input.shots[input.shots.length - 1] as VideoShot
  const duration = last.endSec - first.startSec
  if (!Number.isFinite(duration) || duration <= 0) {
    throw BusinessException.invalidState('脚本时间轴无效，无法整段生成')
  }
  if (duration > MAX_SEGMENT_SEC) {
    throw BusinessException.invalidState('整段时长超过 45 秒，请改为逐镜头生成')
  }
  const timeline = input.shots.flatMap(shot => {
    const visual = shot.visual.trim() || shot.caption.trim()
    if (!visual) return []
    const start = formatSec(shot.startSec - first.startSec)
    const end = formatSec(shot.endSec - first.startSec)
    return [`${start}–${end} 秒：${visual}`]
  })
  return {
    shotIndex: WHOLE_VIDEO_SHOT_INDEX,
    durationSec: Math.max(MIN_SEGMENT_SEC, Math.ceil(duration)),
    body: [...timeline, ...promptTail(input)].filter(Boolean).join('\n'),
  }
}

/** 按参考图顺序说明 图1、图2… 的用途，编号与 images 一一对应 */
export function describeReferences(images: readonly ReferenceImage[]): string {
  const parts: string[] = []
  images.forEach((image, index) => {
    const n = index + 1
    if (image.role === 'first') parts.push(`图${n} 是首帧画面，视频开头画面需与图${n}一致`)
    if (image.role === 'character') {
      parts.push(
        `图${n} 是角色「${image.characterName}」的设定图，只用来确定该角色的长相与服装，视频中该角色必须与图一致；不要复刻设定图的排版和背景`,
      )
    }
  })
  const extras = images.flatMap((image, index) => (image.role === 'extra' ? [index + 1] : []))
  if (extras.length === 1) parts.push(`图${extras[0]} 是补充参考图（画面细节或场景）`)
  if (extras.length > 1) {
    parts.push(`图${extras[0]}–图${extras[extras.length - 1]} 是补充参考图（画面细节或场景）`)
  }
  return parts.length ? `参考图说明：${parts.join('；')}。` : ''
}

function withReferences(
  segment: Segment,
  base: Omit<VideoGenInput, 'description' | 'durationSec'>,
  images: ReferenceImage[],
): VideoGenInput {
  const description = [describeReferences(images), segment.body].filter(Boolean).join('\n')
  return {
    ...base,
    description,
    durationSec: segment.durationSec,
    ...(images.length ? { references: images.map(image => image.ref) } : {}),
  }
}

export function planClipInputs(input: ClipPlanInput): PlannedClip[] {
  if (!input.shots.length) throw BusinessException.invalidState('没有可生成的镜头')
  const segments =
    input.splitMode === VideoClipSplitMode.SINGLE ? [singleSegment(input)] : perShotSegments(input)
  const { assets } = input
  if (assets && input.guideMode === VideoClipGuideMode.FIRST_FRAME && !assets.firstFrame) {
    throw BusinessException.invalidState('首帧模式需要先上传首帧图')
  }
  const base = { aspectRatio: input.aspectRatio, ...(input.audio ? { audio: true } : {}) }
  /** 每段共用的上传参考图 */
  const extras: ReferenceImage[] = assets
    ? assets.references.map(ref => ({ role: 'extra' as const, ref }))
    : []
  /** 每段出场的角色设定图：整段模式为全部角色；逐镜头模式按镜头出场角色 */
  const characterRefsOfSegment = (shot: VideoShot | undefined): ReferenceImage[] =>
    assets
      ? Object.entries(assets.characterViews)
          .filter(
            ([name]) => !shot || !shot.characterNames?.length || shot.characterNames.includes(name),
          )
          .map(([characterName, ref]) => ({ role: 'character' as const, characterName, ref }))
      : []
  return segments.map((segment, index) => {
    const shot = input.splitMode === VideoClipSplitMode.SINGLE ? undefined : input.shots[index]
    const characters = characterRefsOfSegment(shot)
    // 逐镜头模式：该镜头首帧作为该段首帧（图生视频），其余分镜参考图并入该段补充参考图；优先于任务级首帧/参考图
    const shotImages = shot ? assets?.shotImages?.[index] : undefined
    const shotFirst = shotImages?.firstFrame
    const segmentExtras: ReferenceImage[] = [
      ...extras,
      ...(shotImages?.references ?? []).map(ref => ({ role: 'extra' as const, ref })),
    ]
    let clipInput: VideoGenInput
    if (shotFirst) {
      clipInput = {
        ...base,
        description: segment.body,
        durationSec: segment.durationSec,
        firstFrame: shotFirst,
      }
    } else if (index === 0 && assets?.firstFrame && input.guideMode === VideoClipGuideMode.FIRST_FRAME) {
      clipInput = {
        ...base,
        description: segment.body,
        durationSec: segment.durationSec,
        firstFrame: assets.firstFrame,
      }
    } else if (index === 0 && assets?.firstFrame) {
      clipInput = withReferences(segment, base, [
        { role: 'first', ref: assets.firstFrame },
        ...characters,
        ...segmentExtras,
      ])
    } else {
      clipInput = withReferences(segment, base, [...characters, ...segmentExtras])
    }
    if (!clipInput.description.trim() || clipInput.description.length > MAX_DESCRIPTION) {
      throw BusinessException.invalidState('镜头提示词必须为 1–12000 字符')
    }
    return { shotIndex: segment.shotIndex, input: clipInput }
  })
}
