/**
 * @file 脚本规范化
 * @description 纯函数：把 Agent 返回的脚本草稿（含发布文案、推荐 Hashtag 与创作依据）和用户提交的脚本修改、发布文案修改规整为符合共享长度上限的结构，把分段整理成首尾相接、恰好覆盖 [0, 时长] 的时间轴，以及判断修改是否改动了当前脚本。发布文案与创作依据缺失或不合法时置空，不让整个脚本失败。不负责持久化。
 */
import { z } from 'zod'
import {
  normalizeHashtag,
  type RenderVideoRequest,
  type UpdateVideoPublishCopyRequest,
  VIDEO_MAX_CAPTION,
  VIDEO_MAX_CREATIVE_RATIONALE,
  VIDEO_MAX_CHARACTER_NAME,
  VIDEO_MAX_CHARACTER_PERSONA,
  VIDEO_MAX_DRAMA_CHARACTERS,
  VIDEO_MAX_HASHTAGS,
  VIDEO_MAX_HOOK_PATTERN,
  VIDEO_MAX_IMAGE_DESCRIPTION,
  VIDEO_MAX_NEGATIVE_PROMPT,
  VIDEO_MAX_PROMPT,
  VIDEO_MAX_PUBLISH_COPY,
  VIDEO_MAX_SCRIPT,
  VIDEO_MAX_SHOT_VISUAL,
  VIDEO_MAX_SHOTS,
  VIDEO_MAX_TITLE,
  type VideoCharacter,
  type VideoCreativeBasis,
  type VideoShot,
} from '@knowframe/shared'

export const UNTITLED_VIDEO = '未命名视频'

/** Hashtag 的最大长度（含开头的 #），与共享包 hashtagList 的限制一致 */
const HASHTAG_MAX_LENGTH = 100

/** 脚本草稿或脚本修改不可用 */
export class ScriptDraftError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ScriptDraftError'
  }
}

export interface NormalizedScriptDraft {
  title: string
  imageDescription: string
  script: string
  shots: VideoShot[]
  videoPrompt: string
  negativePrompt: string
  /** Agent 按剧情产出的角色列表（name 去重、persona 截断）；自由创作可为空数组 */
  characters: VideoCharacter[]
  publishCopy: string | null
  hashtags: string[]
  creativeBasis: VideoCreativeBasis | null
}

export interface PublishCopyPatch {
  publishCopy?: string | null
  hashtags?: string[]
}

export type ScriptEditPatch = Partial<
  Pick<NormalizedScriptDraft, 'title' | 'script' | 'shots' | 'videoPrompt' | 'negativePrompt'>
>

const looseText = z.string().catch('')

// Agent 输出不可信：字段缺失或类型不对时按空值处理，再由规范化逻辑判断是否可用
const RawShotSchema = z.object({
  startSec: z.coerce.number().catch(Number.NaN),
  endSec: z.coerce.number().catch(Number.NaN),
  visual: looseText,
  caption: looseText,
  scene: looseText,
  characterNames: z.array(z.unknown()).catch([]),
  dialogue: looseText,
})

const RawDraftSchema = z.object({
  title: looseText,
  imageDescription: looseText,
  script: looseText,
  shots: z.array(z.unknown()).catch([]),
  videoPrompt: looseText,
  negativePrompt: looseText,
  characters: z.array(z.unknown()).catch([]),
  publishCopy: looseText,
  hashtags: z.array(z.unknown()).catch([]),
  creativeBasis: z.unknown().catch(null),
})

const RawCharacterSchema = z.object({
  name: looseText,
  persona: looseText,
})

const RawCreativeBasisSchema = z.object({
  hookPattern: looseText,
  rationale: looseText,
})

const round1 = (value: number): number => Math.round(value * 10) / 10

/** 统一换行并去掉首尾空白，超长时截断；trimToWord 时尽量在空白处截断，避免截断单词 */
export function cleanText(
  value: unknown,
  max: number,
  options: { trimToWord?: boolean } = {},
): string {
  if (typeof value !== 'string') return ''
  const normalized = value.replace(/\r\n?/g, '\n').trim()
  if (normalized.length <= max) return normalized
  const cut = normalized.slice(0, max)
  if (!options.trimToWord) return cut
  if (/\s/.test(normalized.charAt(max)) || /\s/.test(cut.charAt(cut.length - 1)))
    return cut.trimEnd()
  const lastSpace = cut.search(/\s\S*$/)
  return lastSpace > 0 ? cut.slice(0, lastSpace).trimEnd() : cut
}

/** 清洗一个出场角色名：trim、截断、去空；调用方负责去重与数量上限 */
function cleanCharacterName(value: unknown): string {
  return cleanText(value, VIDEO_MAX_CHARACTER_NAME)
}

/** 清洗出场角色列表：非字符串丢弃、去空、保持顺序去重、最多 6 个 */
function normalizeCharacterNames(values: unknown): string[] | undefined {
  const names = (Array.isArray(values) ? values : []).map(cleanCharacterName).filter(Boolean)
  if (names.length === 0) return undefined
  return [...new Set(names)].slice(0, 6)
}

/** 把分段整理成首尾相接、恰好覆盖 [0, durationSec] 的时间轴；没有可用分段时返回一段整条时长的分段 */
export function normalizeShots(
  shots: unknown,
  durationSec: number,
  fallbackCaption = '',
): VideoShot[] {
  const clamp = (value: number): number => Math.min(Math.max(value, 0), durationSec)
  const valid = (Array.isArray(shots) ? shots : [])
    .map(shot => RawShotSchema.safeParse(shot))
    .flatMap(result => (result.success ? [result.data] : []))
    .map(shot => ({
      startSec: shot.startSec,
      endSec: shot.endSec,
      visual: cleanText(shot.visual, VIDEO_MAX_SHOT_VISUAL),
      caption: cleanText(shot.caption, VIDEO_MAX_CAPTION, { trimToWord: true }),
      scene: cleanText(shot.scene, VIDEO_MAX_SHOT_VISUAL) || undefined,
      characterNames: normalizeCharacterNames(shot.characterNames),
      dialogue: cleanText(shot.dialogue, VIDEO_MAX_CAPTION * 4) || undefined,
    }))
    .filter(
      shot =>
        Number.isFinite(shot.startSec) &&
        Number.isFinite(shot.endSec) &&
        (shot.visual || shot.caption),
    )
    .map(shot => ({ ...shot, startSec: clamp(shot.startSec), endSec: clamp(shot.endSec) }))
    .filter(shot => shot.endSec > shot.startSec)
    .sort((a, b) => a.startSec - b.startSec)
    .slice(0, VIDEO_MAX_SHOTS)

  const timeline: VideoShot[] = []
  let cursor = 0
  valid.forEach((shot, index) => {
    const endSec = index === valid.length - 1 ? durationSec : round1(shot.endSec)
    if (endSec <= cursor) return
    timeline.push({ ...shot, startSec: cursor, endSec })
    cursor = endSec
  })
  const last = timeline.at(-1)
  if (!last) {
    const caption = cleanText(fallbackCaption, VIDEO_MAX_CAPTION, { trimToWord: true })
    return [{ startSec: 0, endSec: durationSec, visual: '', caption }]
  }
  last.endSec = durationSec
  return timeline
}

/** 规范化为 #正文 格式，丢弃不合法的项，忽略大小写去重并截到上限 */
export function normalizeHashtags(values: unknown): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of Array.isArray(values) ? values : []) {
    if (typeof value !== 'string') continue
    const tag = normalizeHashtag(value)
    if (!tag || tag.length > HASHTAG_MAX_LENGTH) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(tag)
    if (result.length >= VIDEO_MAX_HASHTAGS) break
  }
  return result
}

/** 规整创作依据：钩子模式与创作思路都为空时返回 null */
export function normalizeCreativeBasis(value: unknown): VideoCreativeBasis | null {
  const parsed = RawCreativeBasisSchema.safeParse(value)
  if (!parsed.success) return null
  const hookPattern = cleanText(parsed.data.hookPattern, VIDEO_MAX_HOOK_PATTERN)
  const rationale = cleanText(parsed.data.rationale, VIDEO_MAX_CREATIVE_RATIONALE)
  if (!hookPattern && !rationale) return null
  return { hookPattern, rationale }
}

/** 规整 Agent 产出的角色列表：名称必填去重去空、人设截断、上限 6 个；没有可用角色时返回空数组 */
export function normalizeCharacters(values: unknown): VideoCharacter[] {
  const seen = new Set<string>()
  const result: VideoCharacter[] = []
  for (const value of Array.isArray(values) ? values : []) {
    const parsed = RawCharacterSchema.safeParse(value)
    if (!parsed.success) continue
    const name = cleanText(parsed.data.name, VIDEO_MAX_CHARACTER_NAME)
    if (!name || seen.has(name)) continue
    seen.add(name)
    result.push({
      name,
      persona: cleanText(parsed.data.persona, VIDEO_MAX_CHARACTER_PERSONA),
      imageUrl: null,
    })
    if (result.length >= VIDEO_MAX_DRAMA_CHARACTERS) break
  }
  return result
}

/** 校验并规整 Agent 返回的脚本草稿；缺少脚本或视频提示词时抛出 ScriptDraftError */
export function normalizeScriptDraft(draft: unknown, durationSec: number): NormalizedScriptDraft {
  const parsed = RawDraftSchema.safeParse(draft)
  if (!parsed.success) throw new ScriptDraftError('脚本结果不是 JSON 对象')
  const raw = parsed.data
  const title = cleanText(raw.title, VIDEO_MAX_TITLE, { trimToWord: true })
  const script = cleanText(raw.script, VIDEO_MAX_SCRIPT)
  const videoPrompt = cleanText(raw.videoPrompt, VIDEO_MAX_PROMPT)
  if (!script) throw new ScriptDraftError('脚本结果缺少 script')
  if (!videoPrompt) throw new ScriptDraftError('脚本结果缺少 videoPrompt')
  return {
    title: title || UNTITLED_VIDEO,
    imageDescription: cleanText(raw.imageDescription, VIDEO_MAX_IMAGE_DESCRIPTION),
    script,
    shots: normalizeShots(raw.shots, durationSec, title),
    videoPrompt,
    negativePrompt: cleanText(raw.negativePrompt, VIDEO_MAX_NEGATIVE_PROMPT),
    characters: normalizeCharacters(raw.characters),
    publishCopy: cleanText(raw.publishCopy, VIDEO_MAX_PUBLISH_COPY) || null,
    hashtags: normalizeHashtags(raw.hashtags),
    creativeBasis: normalizeCreativeBasis(raw.creativeBasis),
  }
}

/** 规整用户提交的发布文案修改，只返回提交了的字段；清空的发布文案存为 null（Hashtag 已由共享 schema 规范化） */
export function normalizePublishCopyEdits(edits: UpdateVideoPublishCopyRequest): PublishCopyPatch {
  const patch: PublishCopyPatch = {}
  if (edits.publishCopy !== undefined) {
    patch.publishCopy = cleanText(edits.publishCopy, VIDEO_MAX_PUBLISH_COPY) || null
  }
  if (edits.hashtags !== undefined) patch.hashtags = [...edits.hashtags]
  return patch
}

export interface CurrentScript {
  title: string | null
  script: string | null
  shots: readonly VideoShot[]
  videoPrompt: string | null
  negativePrompt: string | null
}

/** 规整后的修改是否真正改动了当前脚本（标题、脚本、分段或提示词） */
export function hasScriptChanges(patch: ScriptEditPatch, current: CurrentScript): boolean {
  if (patch.title !== undefined && patch.title !== current.title) return true
  if (patch.script !== undefined && patch.script !== current.script) return true
  if (patch.videoPrompt !== undefined && patch.videoPrompt !== current.videoPrompt) return true
  if (patch.negativePrompt !== undefined && patch.negativePrompt !== (current.negativePrompt ?? ''))
    return true
  return patch.shots !== undefined && JSON.stringify(patch.shots) !== JSON.stringify(current.shots)
}

/** 规整用户在渲染前提交的脚本修改，只返回提交了的字段；必填字段被清空时抛出 ScriptDraftError */
export function normalizeScriptEdits(
  edits: RenderVideoRequest,
  durationSec: number,
): ScriptEditPatch {
  const patch: ScriptEditPatch = {}
  if (edits.title !== undefined) {
    const title = cleanText(edits.title, VIDEO_MAX_TITLE, { trimToWord: true })
    if (!title) throw new ScriptDraftError('标题不能为空')
    patch.title = title
  }
  if (edits.script !== undefined) {
    const script = cleanText(edits.script, VIDEO_MAX_SCRIPT)
    if (!script) throw new ScriptDraftError('脚本不能为空')
    patch.script = script
  }
  if (edits.videoPrompt !== undefined) {
    const videoPrompt = cleanText(edits.videoPrompt, VIDEO_MAX_PROMPT)
    if (!videoPrompt) throw new ScriptDraftError('视频提示词不能为空')
    patch.videoPrompt = videoPrompt
  }
  if (edits.negativePrompt !== undefined) {
    patch.negativePrompt = cleanText(edits.negativePrompt, VIDEO_MAX_NEGATIVE_PROMPT)
  }
  if (edits.shots !== undefined) {
    patch.shots = normalizeShots(edits.shots, durationSec, patch.title)
  }
  return patch
}
