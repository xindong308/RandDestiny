/**
 * @file 单个分镜的参考图单元格
 * @description 在分镜进度表中按镜头展示分镜参考图（参考图/首帧，一张合一）：无图时提供上传与 AI 生成入口，生成中展示状态，失败展示原因并允许重试，成功后展示预览并允许删除；上传与 AI 生成都会覆盖同一镜头已有图片。
 */
import { App, Button, Flex, Image, Popconfirm, Tag, Typography } from 'antd'
import { ShotReferenceStatus, type VideoShotReference } from '@knowframe/shared'
import { getErrorMessage } from '@/lib/request'
import {
  useDeleteShotReference,
  useGenerateShotReference,
  useUploadShotReference,
} from '../api/shot-references.api'
import { validateViewImage } from '../product-views'
import { SHOT_REFERENCE_STATUS_META } from '../shot-references'
import { UploadButton } from './ReferenceImageTile'

interface ShotReferenceCellProps {
  generationId: string
  shotIndex: number
  reference: VideoShotReference | undefined
  /** 生成或审核执行中禁止修改 */
  disabled: boolean
}

export function ShotReferenceCell({
  generationId,
  shotIndex,
  reference,
  disabled,
}: ShotReferenceCellProps): React.JSX.Element {
  const { message } = App.useApp()
  const upload = useUploadShotReference()
  const generate = useGenerateShotReference()
  const remove = useDeleteShotReference()

  const uploading = upload.isPending && upload.variables?.shotIndex === shotIndex
  const generating = generate.isPending && generate.variables?.shotIndex === shotIndex
  const deleting = remove.isPending && remove.variables?.shotIndex === shotIndex

  const status = reference?.status ?? ShotReferenceStatus.NONE
  const running = status === ShotReferenceStatus.PENDING || status === ShotReferenceStatus.RUNNING

  const handleUpload = (file: File): void => {
    if (disabled) return
    const invalid = validateViewImage(file)
    if (invalid) {
      message.error(invalid)
      return
    }
    upload.mutate(
      { generationId, shotIndex, file },
      {
        onSuccess: () => message.success('已上传分镜参考图'),
        onError: error => message.error(`上传失败：${getErrorMessage(error)}`),
      },
    )
  }

  const handleGenerate = (): void => {
    if (disabled || running) return
    generate.mutate(
      { generationId, shotIndex },
      {
        onSuccess: () => message.success('已提交分镜参考图生成'),
        onError: error => message.error(`生成失败：${getErrorMessage(error)}`),
      },
    )
  }

  const handleDelete = (): void => {
    if (disabled) return
    remove.mutate(
      { generationId, shotIndex },
      {
        onSuccess: () => message.success('已删除分镜参考图'),
        onError: error => message.error(`删除失败：${getErrorMessage(error)}`),
      },
    )
  }

  return (
    <Flex vertical gap={4}>
      <Flex gap={4} wrap align="center">
        {running && <Tag color="processing">{SHOT_REFERENCE_STATUS_META[status].label}</Tag>}
        {status === ShotReferenceStatus.FAILED && (
          <Tag color="error">{SHOT_REFERENCE_STATUS_META[status].label}</Tag>
        )}
        <UploadButton
          label="上传"
          disabled={disabled || uploading}
          uploading={uploading}
          onSelect={handleUpload}
        />
        <Button
          size="small"
          type="text"
          disabled={disabled || running || generating}
          loading={generating}
          onClick={handleGenerate}
        >
          AI 生成
        </Button>
        {status !== ShotReferenceStatus.NONE && (
          <Popconfirm
            title="删除这个分镜的参考图？"
            okText="删除"
            cancelText="取消"
            onConfirm={handleDelete}
          >
            <Button size="small" type="text" danger disabled={disabled || deleting} loading={deleting}>
              删除
            </Button>
          </Popconfirm>
        )}
      </Flex>
      {status === ShotReferenceStatus.FAILED && reference?.error && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {reference.error}
        </Typography.Text>
      )}
      {reference?.mediaUrl && (
        <Image
          src={reference.mediaUrl}
          alt={`分镜 ${shotIndex + 1} 参考图`}
          width={96}
          style={{ borderRadius: 6 }}
        />
      )}
    </Flex>
  )
}