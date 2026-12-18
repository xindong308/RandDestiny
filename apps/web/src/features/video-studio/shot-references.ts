/**
 * @file 分镜参考图展示规则
 * @description 逐镜头分镜参考图（每个镜头一张参考图/首帧，合一）的状态标签、按镜头取参考图、是否仍在生成（决定是否轮询），以及上传请求的 multipart 表单构造。纯函数，便于单测。
 */
import { ShotReferenceStatus, type VideoShotReference } from '@knowframe/shared'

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

/** 列表只返回已有记录的镜头，未生成参考图的镜头返回 undefined */
export function shotReferenceOf(
  list: readonly VideoShotReference[],
  shotIndex: number,
): VideoShotReference | undefined {
  return list.find(item => item.shotIndex === shotIndex)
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

export function buildShotReferenceUploadForm(file: Blob): FormData {
  const form = new FormData()
  form.append('image', file)
  return form
}