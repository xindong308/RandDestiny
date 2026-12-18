/**
 * @file 参考图与首帧面板
 * @description 生成视频页和补充素材弹窗共用首帧与参考图管理。弹窗中先暂存所选文件，确认后上传。生成或审核中禁止修改。
 */
import {
  VIDEO_MAX_REFERENCE_IMAGES,
  type VideoGeneration,
  VideoReferenceRole,
} from '@knowframe/shared'
import { App, Button, Card, Flex, Result, Skeleton, Tag, Typography } from 'antd'
import { useState } from 'react'
import { getErrorMessage } from '@/lib/request'
import {
  useDeleteReferenceImage,
  useReferenceImages,
  useUploadReferenceImage,
} from '../api/reference-images.api'
import { validateViewImage } from '../product-views'
import { remainingReferenceSlots } from '../reference-images'
import { ReferenceImageTile, UploadButton, UploadTile } from './ReferenceImageTile'

interface ReferenceImagesPanelProps {
  generation: VideoGeneration
  embedded?: boolean
}

export function ReferenceImagesPanel({
  generation,
  embedded,
}: ReferenceImagesPanelProps): React.JSX.Element {
  const locked = generation.running || generation.scriptReview.running
  const notice = locked && <Tag color="processing">任务执行中，暂不可修改</Tag>
  const editor = (
    <ImageEditor
      key={generation.id}
      generationId={generation.id}
      locked={locked}
      embedded={embedded}
    />
  )
  if (embedded)
    return (
      <Flex vertical gap={12}>
        {notice}
        {editor}
      </Flex>
    )
  return (
    <Card title="2. 参考图与首帧" size="small" extra={notice}>
      {editor}
    </Card>
  )
}

function ImageEditor({
  generationId,
  locked,
  embedded,
}: {
  generationId: string
  locked: boolean
  embedded?: boolean
}): React.JSX.Element {
  const { message } = App.useApp()
  const { data: set, isLoading, error, refetch } = useReferenceImages(generationId)
  const upload = useUploadReferenceImage()
  const remove = useDeleteReferenceImage()
  const [selection, setSelection] = useState<{ role: VideoReferenceRole; file: File }>()
  const busy = locked || upload.isPending || remove.isPending
  const disabled = busy || Boolean(selection)

  if (isLoading) return <Skeleton active paragraph={{ rows: 3 }} />
  if (!set) {
    return (
      <Result
        status="error"
        title={getErrorMessage(error)}
        extra={<Button onClick={() => void refetch()}>重试</Button>}
      />
    )
  }

  const uploadingRole = upload.isPending ? upload.variables?.role : undefined
  const deletingId = remove.isPending ? remove.variables?.imageId : undefined
  const remaining = remainingReferenceSlots(set)
  const { firstFrame } = set

  const handleUpload = (role: VideoReferenceRole, file: File): void => {
    if (busy) return
    upload.mutate(
      { generationId, role, file },
      {
        onSuccess: () => {
          setSelection(undefined)
          message.success(role === VideoReferenceRole.FIRST_FRAME ? '已上传首帧图' : '已添加参考图')
        },
        onError: err => message.error(getErrorMessage(err)),
      },
    )
  }

  const selectImage = (role: VideoReferenceRole, file: File): void => {
    if (disabled) return
    const invalid = validateViewImage(file)
    if (invalid) {
      message.error(invalid)
      return
    }
    if (embedded) setSelection({ role, file })
    else handleUpload(role, file)
  }

  const handleDelete = (imageId: string): void =>
    remove.mutate(
      { generationId, imageId },
      {
        onSuccess: () => message.success('已删除'),
        onError: err => message.error(getErrorMessage(err)),
      },
    )

  const firstFrameUpload = {
    disabled,
    uploading: uploadingRole === VideoReferenceRole.FIRST_FRAME,
    onSelect: (file: File) => selectImage(VideoReferenceRole.FIRST_FRAME, file),
  }

  const hint = (text: string): React.JSX.Element => (
    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
      {text}
    </Typography.Text>
  )

  return (
    <>
      <Flex vertical gap={8}>
        <Flex gap={8} align="baseline" wrap>
          <Typography.Text strong>
            参考图（{set.references.length}/{VIDEO_MAX_REFERENCE_IMAGES}）
          </Typography.Text>
          {hint('首帧图仅在首帧优先时用作开头，再次上传会替换；参考图补充产品细节、使用场景或包装。')}
        </Flex>
        <div className="reference-image-grid">
          {firstFrame ? (
            <ReferenceImageTile
              badge="首帧"
              imageUrl={firstFrame.imageUrl}
              alt="首帧图"
              disabled={disabled}
              deleting={deletingId === firstFrame.id}
              onDelete={() => handleDelete(firstFrame.id)}
              extra={<UploadButton label="替换" {...firstFrameUpload} />}
            />
          ) : (
            <UploadTile label="上传首帧图" {...firstFrameUpload} />
          )}
          {set.references.map((image, index) => (
            <ReferenceImageTile
              key={image.id}
              imageUrl={image.imageUrl}
              alt={`参考图 ${index + 1}`}
              disabled={disabled}
              deleting={deletingId === image.id}
              onDelete={() => handleDelete(image.id)}
            />
          ))}
          {remaining > 0 && (
            <UploadTile
              label="添加参考图"
              disabled={disabled}
              uploading={uploadingRole === VideoReferenceRole.REFERENCE}
              onSelect={file => selectImage(VideoReferenceRole.REFERENCE, file)}
            />
          )}
        </div>
      </Flex>
      {selection && (
        <Flex gap={8} align="center" wrap>
          <Typography.Text style={{ flex: '1 1 180px', overflowWrap: 'anywhere' }}>
            {selection.role === VideoReferenceRole.FIRST_FRAME ? '首帧图' : '参考图'} ·{' '}
            {selection.file.name}
          </Typography.Text>
          <Button disabled={upload.isPending} onClick={() => setSelection(undefined)}>
            取消选择
          </Button>
          <Button
            type="primary"
            disabled={busy}
            loading={upload.isPending}
            onClick={() => handleUpload(selection.role, selection.file)}
          >
            {selection.role === VideoReferenceRole.FIRST_FRAME && firstFrame
              ? '确认替换首帧'
              : '确认上传'}
          </Button>
        </Flex>
      )}
    </>
  )
}
