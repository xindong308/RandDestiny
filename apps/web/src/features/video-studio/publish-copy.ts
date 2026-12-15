/**
 * @file 发布文案展示与编辑请求
 * @description 纯函数：把发布文案与推荐 Hashtag 拼成可直接粘贴到平台的文本，并把发布文案编辑表单转换为请求体（Hashtag 按共享规则规范化与校验）。
 */
import {
  type UpdateVideoPublishCopyRequest,
  UpdateVideoPublishCopyRequestSchema,
} from '@knowframe/shared'

/** 发布文案与 Hashtag 拼成一段，Hashtag 另起一段并以空格分隔 */
export function formatPublishText(publishCopy: string | null, hashtags: readonly string[]): string {
  return [publishCopy?.trim(), hashtags.join(' ')].filter(Boolean).join('\n\n')
}

export interface PublishCopyFormValues {
  publishCopy: string
  hashtags: string[]
}

export type PublishCopyRequestResult =
  { ok: true; value: UpdateVideoPublishCopyRequest } | { ok: false; error: string }

export function buildPublishCopyRequest(values: PublishCopyFormValues): PublishCopyRequestResult {
  const parsed = UpdateVideoPublishCopyRequestSchema.safeParse({
    publishCopy: values.publishCopy,
    hashtags: values.hashtags,
  })
  if (parsed.success) return { ok: true, value: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? '发布文案不合法' }
}
