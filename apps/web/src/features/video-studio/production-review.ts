/**
 * @file 生成前审核状态
 * @description 区分未保存编辑和审核失效。生成前审核可选：`matchesReviewedDraft` 只用于判断当前草稿是否仍对应当前审核（供审核面板提示过期），不再参与生成按钮禁用；定向优化可继续使用旧建议，但不能覆盖手工改稿。
 */
import type { RenderVideoRequest, VideoGeneration } from '@knowframe/shared'

type SavedDraft = Pick<
  VideoGeneration,
  | 'title'
  | 'script'
  | 'videoPrompt'
  | 'negativePrompt'
  | 'shots'
  | 'clipSplitMode'
  | 'clipGuideMode'
  | 'clipAudio'
>

export function matchesReviewedDraft(
  saved: SavedDraft & Pick<VideoGeneration, 'productionReviewCurrent'>,
  draft: RenderVideoRequest,
): boolean {
  return Boolean(saved.productionReviewCurrent) && matchesSavedDraft(saved, draft)
}

export function matchesSavedDraft(saved: SavedDraft, draft: RenderVideoRequest): boolean {
  return (
    draft.title === saved.title &&
    draft.script === saved.script &&
    draft.videoPrompt === saved.videoPrompt &&
    draft.negativePrompt === (saved.negativePrompt ?? '') &&
    draft.clipSplitMode === saved.clipSplitMode &&
    draft.clipGuideMode === saved.clipGuideMode &&
    draft.clipAudio === saved.clipAudio &&
    draft.shots?.length === saved.shots.length &&
    draft.shots.every((shot, index) => {
      const original = saved.shots[index]
      return (
        original?.startSec === shot.startSec &&
        original.endSec === shot.endSec &&
        original.caption === shot.caption &&
        original.visual === shot.visual
      )
    })
  )
}
