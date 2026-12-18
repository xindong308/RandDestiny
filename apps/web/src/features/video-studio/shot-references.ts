/**
 * @file 分镜参考图展示规则
 * @description 逐镜头分镜参考图（每个镜头首帧最多 1 张、参考图若干，合计最多 3 张）的状态标签、按镜头与角色取图的纯函数、是否仍在生成（决定是否轮询）与上传请求的 multipart 表单构造。纯函数，便于单测。
 */
import {
  ShotReferenceRole,
  ShotReferenceStatus,
  type VideoShotReference,
  VIDEO_MAX_SHOT_REFERENCES,
} from '@knowframe/shared'

export interface ShotReferenceStatusMeta {
  label: string
  color: string
}

export const SHOT_REFERENCE_STATUS_META: Record<ShotReferenceStatus, ShotReferenceStatusMeta> = {
  [ShotReferenceStatus.NONE]: { label: '未生成', color: 'default' },
  [ShotReferenceStatus.PENDING]: { label: '排队中', color: 'processing' },
  [ShotReferenceStatus.RUNNING]: { label: '生成中', color: 'processing' },
  [ShotReferenceStatus.SUCCEEDED]: { label: '已生成', color: 'success' },
  [ShotReferenceStatus.FAILED]: { label: '失败', color: 'error' },
}

/** 某个分镜的首帧（role=first_frame）；列表只返回已有记录的镜头，无首帧返回 undefined */
export function shotFirstFrameOf(
  list: readonly VideoShotReference[],
  shotIndex: number,
): VideoShotReference | undefined {
  return list.find(
    item => item.shotIndex === shotIndex && item.role === ShotReferenceRole.FIRST_FRAME,
  )
}

/** 某个分镜的参考图（role=reference），按创建时间正序 */
export function shotReferenceImagesOf(
  list: readonly VideoShotReference[],
  shotIndex: number,
): VideoShotReference[] {
  return list
    .filter(item => item.shotIndex === shotIndex && item.role === ShotReferenceRole.REFERENCE)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** 某个分镜已有的首帧与参考图总数（不含未生成记录的镜头） */
export function shotReferenceCountOf(list: readonly VideoShotReference[], shotIndex: number): number {
  return list.filter(item => item.shotIndex === shotIndex).length
}

/** 该分镜还能继续上传或生成（未达每镜头总数上限） */
export function canAddShotReference(
  list: readonly VideoShotReference[],
  shotIndex: number,
): boolean {
  return shotReferenceCountOf(list, shotIndex) < VIDEO_MAX_SHOT_REFERENCES
}

export function isShotReferenceGenerating(reference: VideoShotReference): boolean {
  return (
    reference.status === ShotReferenceStatus.PENDING ||
    reference.status === ShotReferenceStatus.RUNNING
  )
}

/** 有任何镜头还在排队或生成时需要轮询 */
export function shouldPollShotReferences(
  list: readonly VideoShotReference[] | undefined,
): boolean {
  return Boolean(list?.some(isShotReferenceGenerating))
}

export function buildShotReferenceUploadForm(file: Blob, role: ShotReferenceRole): FormData {
  const form = new FormData()
  form.append('image', file)
  form.append('role', role)
  return form
}