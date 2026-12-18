/**
 * @file 单个分镜的参考图单元格
 * @description 在分镜进度表中按镜头展示分镜参考图与首帧（每个镜头首帧最多 1 张、参考图若干，合计最多 3 张）：首帧一个槽位、参考图若干槽位；无图时提供十字虚线方框的上传入口，并分首帧/参考图两个 AI 生成入口；生成中展示状态，失败展示原因并允许删除重试，成功后展示预览并允许删除；不再覆盖已有图片。
 */
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  App,
  Button,
  Flex,
  Image,
  Popconfirm,
  Spin,
  Tag,
  Tooltip,
  Upload,
} from 'antd'
import { ShotReferenceRole, ShotReferenceStatus, type VideoShotReference } from '@knowframe/shared'
import { getErrorMessage } from '@/lib/request'
import {
  useDeleteShotReference,
  useGenerateShotReference,
  useUploadShotReference,
} from '../api/shot-references.api'
import { validateViewImage } from '../product-views'
import {
  canAddShotReference,
  isShotReferenceGenerating,
  SHOT_REFERENCE_STATUS_META,
  shotFirstFrameOf,
  shotReferenceImagesOf,
} from '../shot-references'

const MIME_TYPES = 'image/png,image/jpeg,image/webp'

function selectOnly(onSelect: (file: File) => void) {
  return (file: File): false => {
    onSelect(file)
    return false
  }
}

interface ShotReferenceCellProps {
  generationId: string
  shotIndex: number
  /** 该生成任务的全部分镜参考图，组件按 shotIndex 过滤 */
  references: VideoShotReference[]
  /** 生成或审核执行中禁止修改 */
  disabled: boolean
}

export function ShotReferenceCell({
  generationId,
  shotIndex,
  references,
  disabled,
}: ShotReferenceCellProps): React.JSX.Element {
  const { message } = App.useApp()
  const upload = useUploadShotReference()
  const generate = useGenerateShotReference()
  const remove = useDeleteShotReference()

  const firstFrame = shotFirstFrameOf(references, shotIndex)
  const referenceImages = shotReferenceImagesOf(references, shotIndex)
  const canAdd = canAddShotReference(references, shotIndex)

  const handleUpload = (role: ShotReferenceRole, file: File): void => {
    if (disabled) return
    const invalid = validateViewImage(file)
    if (invalid) {
      message.error(invalid)
      return
    }
    upload.mutate(
      { generationId, shotIndex, role, file },
      {
        onSuccess: () => message.success('已上传分镜参考图'),
        onError: error => message.error(`上传失败：${getErrorMessage(error)}`),
      },
    )
  }

  const handleGenerate = (role: ShotReferenceRole): void => {
    if (disabled) return
    generate.mutate(
      { generationId, shotIndex, role },
      {
        onSuccess: () => message.success('已提交分镜参考图生成'),
        onError: error => message.error(`生成失败：${getErrorMessage(error)}`),
      },
    )
  }

  const handleDelete = (referenceId: string): void => {
    if (disabled) return
    remove.mutate(
      { generationId, referenceId },
      {
        onSuccess: () => message.success('已删除分镜参考图'),
        onError: error => message.error(`删除失败：${getErrorMessage(error)}`),
      },
    )
  }

  return (
    <Flex vertical gap={8} align="center">
      <Flex gap={8} wrap align="center" justify="center">
        {firstFrame ? (
          <ShotImageTile
            reference={firstFrame}
            alt={`分镜 ${shotIndex + 1} 首帧`}
            badge="首帧"
            disabled={disabled}
            deleting={remove.isPending && remove.variables?.referenceId === firstFrame.id}
            onDelete={() => handleDelete(firstFrame.id)}
          />
        ) : (
          canAdd && (
            <ShotAddSlot
              label="首帧"
              disabled={disabled}
              loading={upload.isPending && upload.variables?.role === ShotReferenceRole.FIRST_FRAME}
              onFile={file => handleUpload(ShotReferenceRole.FIRST_FRAME, file)}
            />
          )
        )}
        {referenceImages.map((reference, index) => (
          <ShotImageTile
            key={reference.id}
            reference={reference}
            alt={`分镜 ${shotIndex + 1} 参考图 ${index + 1}`}
            badge={`参考 ${index + 1}`}
            disabled={disabled}
            deleting={remove.isPending && remove.variables?.referenceId === reference.id}
            onDelete={() => handleDelete(reference.id)}
          />
        ))}
        {canAdd && (
          <ShotAddSlot
            label="参考图"
            disabled={disabled}
            loading={upload.isPending && upload.variables?.role === ShotReferenceRole.REFERENCE}
            onFile={file => handleUpload(ShotReferenceRole.REFERENCE, file)}
          />
        )}
      </Flex>
      <Flex gap={8} wrap align="center" justify="center">
        <Button
          size="small"
          type="text"
          disabled={disabled || Boolean(firstFrame) || !canAdd}
          loading={generate.isPending && generate.variables?.role === ShotReferenceRole.FIRST_FRAME}
          onClick={() => handleGenerate(ShotReferenceRole.FIRST_FRAME)}
        >
          AI 首帧
        </Button>
        <Button
          size="small"
          type="text"
          disabled={disabled || !canAdd}
          loading={generate.isPending && generate.variables?.role === ShotReferenceRole.REFERENCE}
          onClick={() => handleGenerate(ShotReferenceRole.REFERENCE)}
        >
          AI 参考图
        </Button>
      </Flex>
    </Flex>
  )
}

function ShotAddSlot({
  label,
  disabled,
  loading,
  onFile,
}: {
  label: string
  disabled: boolean
  loading: boolean
  onFile: (file: File) => void
}): React.JSX.Element {
  return (
    <Upload
      accept={MIME_TYPES}
      showUploadList={false}
      disabled={disabled}
      beforeUpload={selectOnly(onFile)}
    >
      <div
        style={{
          width: 60,
          aspectRatio: '3 / 4',
          borderRadius: 6,
          border: '1px dashed var(--ant-color-border-secondary)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          color: 'var(--ant-color-text-secondary)',
          background: 'var(--ant-color-fill-tertiary)',
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        {loading ? <Spin size="small" /> : <PlusOutlined />}
        <span style={{ fontSize: 12 }}>{label}</span>
      </div>
    </Upload>
  )
}

interface ShotImageTileProps {
  reference: VideoShotReference | undefined
  alt: string
  badge: string
  disabled: boolean
  deleting: boolean
  onDelete: () => void
}

function ShotImageTile({
  reference,
  alt,
  badge,
  disabled,
  deleting,
  onDelete,
}: ShotImageTileProps): React.JSX.Element {
  if (!reference) return <></>
  const running = isShotReferenceGenerating(reference)
  const status = reference?.status ?? ShotReferenceStatus.NONE
  const failed = reference.status === ShotReferenceStatus.FAILED
  return (
    <Tooltip title={failed && reference.error ? reference.error : undefined}>
      <div
        style={{
          position: 'relative',
          width: 60,
          aspectRatio: '3 / 4',
          borderRadius: 6,
          overflow: 'hidden',
          border: '1px solid var(--ant-color-border-secondary)',
          background: 'var(--ant-color-fill-quaternary)',
        }}
      >
        <span
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            zIndex: 1,
            fontSize: 10,
            lineHeight: '16px',
            color: '#fff',
            background: 'rgba(0,0,0,0.55)',
            padding: '0 4px',
            borderBottomRightRadius: 6,
          }}
        >
          {badge}
        </span>
        {reference.mediaUrl ? (
          <Image
            src={reference.mediaUrl}
            alt={alt}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            preview={{ mask: null }}
          />
        ) : running ? (
          <Flex align="center" justify="center" style={{ width: '100%', height: '100%' }}>
            <Spin size="small" />
          </Flex>
        ) : (
          <Flex align="center" justify="center" style={{ width: '100%', height: '100%' }}>
            <Tag color={SHOT_REFERENCE_STATUS_META[status].color} style={{ marginInlineEnd: 0 }}>
              {SHOT_REFERENCE_STATUS_META[status].label}
            </Tag>
          </Flex>
        )}
        {!disabled && (
          <Popconfirm title={`删除${alt}？`} okText="删除" cancelText="取消" onConfirm={onDelete}>
            <Button
              size="small"
              type="text"
              danger
              icon={<DeleteOutlined />}
              loading={deleting}
              aria-label={`删除${alt}`}
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                zIndex: 2,
                height: 20,
                minWidth: 20,
                padding: 0,
                color: '#fff',
                background: 'rgba(0,0,0,0.5)',
                borderRadius: '0 0 0 6px',
              }}
            />
          </Popconfirm>
        )}
      </div>
    </Tooltip>
  )
}