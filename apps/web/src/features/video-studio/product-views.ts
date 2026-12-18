/**
 * @file 角色设定图展示规则
 * @description 角色设定图（每个剧情角色一张外观设定图）按角色分组的版本状态标签、每组最新一次生成、可回选的历史版本、还没有设定图的角色、能否确认与不能确认的原因、是否需要轮询、本次生成的开始时间与已等待时长文案、按角色名取脚本产出的形象描述，以及人工上传图片的前端校验与请求体构造（参考图上传共用同一校验）。纯函数，便于单测。
 */
import {
  type ProductViewCharacter,
  type ProductViewItem,
  type ProductViewSet,
  type VideoCharacter,
  ProductViewStatus,
  VIDEO_IMAGE_MIME_TYPES,
  VIDEO_MAX_IMAGE_BYTES,
} from '@knowframe/shared'
import type { StatusBadge } from './generation-status'

export const PRODUCT_VIEW_STATUS_META: Record<ProductViewStatus, StatusBadge> = {
  [ProductViewStatus.PENDING]: { label: '排队中', color: 'processing' },
  [ProductViewStatus.RUNNING]: { label: '生成中', color: 'processing' },
  [ProductViewStatus.SUCCEEDED]: { label: '已生成', color: 'success' },
  [ProductViewStatus.FAILED]: { label: '失败', color: 'error' },
}

function isUnfinished(item: ProductViewItem): boolean {
  return item.status === ProductViewStatus.PENDING || item.status === ProductViewStatus.RUNNING
}

/** 该角色最新的一个版本（可能还在排队或已失败），用于在当前图之上展示进度与失败原因 */
export function latestAttempt(character: ProductViewCharacter): ProductViewItem | null {
  return character.history[0] ?? null
}

/** 该角色有图片、可以回选的版本，保持接口返回的时间倒序 */
export function selectableVersions(character: ProductViewCharacter): ProductViewItem[] {
  return character.history.filter(item => item.imageUrl)
}

export type ConfirmCheck = { ok: true } | { ok: false; reason: string }

/** 还没有可用设定图的角色名，按脚本中的角色顺序 */
export function missingCharacters(set: ProductViewSet): string[] {
  return set.characters
    .filter(character => !character.current?.imageUrl)
    .map(character => character.characterName)
}

export function checkConfirmable(set: ProductViewSet): ConfirmCheck {
  if (set.running) return { ok: false, reason: '设定图生成中，完成后再确认' }
  if (set.characters.length === 0) return { ok: false, reason: '脚本还没有产出角色' }
  const missing = missingCharacters(set)
  if (missing.length > 0) {
    return { ok: false, reason: `还缺 ${missing.length} 个角色的设定图：${missing.join('、')}` }
  }
  if (set.confirmed) return { ok: false, reason: '全部角色设定图已确认' }
  return { ok: true }
}

/** 生成任务排队或执行中，或刚写完脚本、服务端即将自动开始生成时需要轮询 */
export function shouldPollProductViews(
  set: ProductViewSet | undefined,
  generationRunning: boolean,
): boolean {
  if (generationRunning) return true
  if (!set) return false
  return set.running || set.characters.some(character => character.history.some(isUnfinished))
}

/** 正在排队或生成的版本中最早的创建时间，作为本次生成的开始时间 */
export function runningSince(set: ProductViewSet | undefined): string | undefined {
  return set?.characters
    .flatMap(character => character.history)
    .filter(isUnfinished)
    .map(item => item.createdAt)
    .sort()[0]
}

/** 该角色是否正在排队或生成（用于在卡片上展示进度）；只看该角色最新版本，整轮进度由 set.running 在页面顶部提示 */
export function isCharacterGenerating(
  _set: ProductViewSet,
  character: ProductViewCharacter,
): boolean {
  const latest = latestAttempt(character)
  return (
    latest?.status === ProductViewStatus.PENDING || latest?.status === ProductViewStatus.RUNNING
  )
}

export function formatWaited(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return minutes > 0 ? `${minutes} 分 ${seconds % 60} 秒` : `${seconds} 秒`
}

const MIME_TYPES: readonly string[] = VIDEO_IMAGE_MIME_TYPES

/** 上传前的快速校验；最终以服务端按文件签名识别的结果为准 */
export function validateViewImage(file: Pick<File, 'type' | 'size'>): string | null {
  if (!MIME_TYPES.includes(file.type)) return '图片只支持 PNG、JPEG、WebP'
  if (file.size > VIDEO_MAX_IMAGE_BYTES) {
    return `图片不能超过 ${VIDEO_MAX_IMAGE_BYTES / 1024 / 1024} MB`
  }
  return null
}

export function buildViewUploadForm(file: Blob, characterName: string): FormData {
  const form = new FormData()
  form.append('image', file)
  form.append('characterName', characterName)
  return form
}

/** 按角色名从生成任务的剧情角色里取脚本产出的人设描述；角色不存在时返回 undefined */
export function characterPersona(
  characters: readonly VideoCharacter[],
  characterName: string,
): string | undefined {
  return characters.find(character => character.name === characterName)?.persona
}

/** 角色人设描述是否已填写（去除首尾空白后非空） */
export function hasPersona(persona: string | undefined): boolean {
  return Boolean(persona?.trim())
}
