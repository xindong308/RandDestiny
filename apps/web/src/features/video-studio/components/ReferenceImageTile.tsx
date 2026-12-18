/**
 * @file 参考图格子
 * @description 参考图与首帧面板中的单个图片格子：可点击放大的图片预览、带二次确认的删除按钮与可选的附加操作，以及上传占位格子与小号上传按钮；只负责展示，上传与删除由面板处理。
 */
import { DeleteOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons'
import { VIDEO_IMAGE_MIME_TYPES } from '@knowframe/shared'
import { Button, Flex, Image, Popconfirm, Typography, Upload } from 'antd'

const TILE_STYLE: React.CSSProperties = {
  width: '100%',
  aspectRatio: '1 / 1',
  borderRadius: 8,
  overflow: 'hidden',
  background: 'var(--ant-color-fill-quaternary)',
}

interface ReferenceImageTileProps {
  imageUrl: string
  alt: string
  disabled: boolean
  deleting: boolean
  onDelete: () => void
  /** 放在删除按钮旁的其他操作，例如替换 */
  extra?: React.ReactNode
  /** 覆盖在图片左上角的区分标记，例如「首帧」 */
  badge?: React.ReactNode
}

export function ReferenceImageTile({
  imageUrl,
  alt,
  disabled,
  deleting,
  onDelete,
  extra,
  badge,
}: ReferenceImageTileProps): React.JSX.Element {
  return (
    <Flex vertical gap={4}>
      <Flex align="center" justify="center" className="reference-tile-media" style={TILE_STYLE}>
        {badge && <span className="reference-tile-badge">{badge}</span>}
        <Image
          src={imageUrl}
          alt={alt}
          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        />
      </Flex>
      <Flex gap={4} wrap>
        {extra}
        <Popconfirm title={`删除这张${alt}？`} okText="删除" cancelText="取消" onConfirm={onDelete}>
          <Button
            size="small"
            type="text"
            danger
            icon={<DeleteOutlined />}
            disabled={disabled}
            loading={deleting}
          >
            删除
          </Button>
        </Popconfirm>
      </Flex>
    </Flex>
  )
}

interface UploadTileProps {
  label: string
  disabled: boolean
  uploading: boolean
  onSelect: (file: File) => void
}

export function UploadTile({
  label,
  disabled,
  uploading,
  onSelect,
}: UploadTileProps): React.JSX.Element {
  return (
    <Upload
      accept={VIDEO_IMAGE_MIME_TYPES.join(',')}
      showUploadList={false}
      disabled={disabled}
      beforeUpload={selectOnly(onSelect)}
      style={{ display: 'block' }}
    >
      <Button
        type="dashed"
        block
        disabled={disabled}
        loading={uploading}
        style={{ ...TILE_STYLE, height: 'auto', flexDirection: 'column' }}
      >
        {!uploading && <PlusOutlined />}
        <Typography.Text type="secondary">{label}</Typography.Text>
      </Button>
    </Upload>
  )
}

function selectOnly(onSelect: (file: File) => void) {
  return (file: File): false => {
    onSelect(file)
    return false
  }
}

export function UploadButton({
  label,
  disabled,
  uploading,
  onSelect,
}: UploadTileProps): React.JSX.Element {
  return (
    <Upload
      accept={VIDEO_IMAGE_MIME_TYPES.join(',')}
      showUploadList={false}
      disabled={disabled}
      beforeUpload={selectOnly(onSelect)}
    >
      <Button
        size="small"
        type="text"
        icon={<UploadOutlined />}
        disabled={disabled}
        loading={uploading}
      >
        {label}
      </Button>
    </Upload>
  )
}
