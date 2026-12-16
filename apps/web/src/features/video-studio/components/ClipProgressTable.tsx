/**
 * @file 镜头素材进度表
 * @description 按镜头列出最新一次生成的素材（整段一次生成的素材显示为“整段”）：状态与失败原因、规格、是否带原生声音（有声/静音）、片段预览、勾选再次付费重新生成，以及结果待核对素材的人工处置入口；状态未知或仍在进行的素材不可勾选重新生成。
 */
import { type VideoClip, VideoClipStatus } from '@knowframe/shared'
import { Button, Checkbox, Flex, Popconfirm, Table, Tag, Typography } from 'antd'
import {
  canRegenerateClip,
  clipAudioLabel,
  type ClipModelCatalog,
  CLIP_STATUS_LABELS,
  clipShotLabel,
  formatClipSpec,
  latestClips,
} from '../video-clips'

interface ClipProgressTableProps {
  clips: VideoClip[]
  /** 模型设置目录，用于把模型标识显示为展示名；历史标识不在目录中时显示标识本身 */
  models?: ClipModelCatalog
  selected: string[]
  /** 不可勾选重新生成（表单禁用或视频生成服务未配置） */
  selectionDisabled: boolean
  onSelectionChange: (ids: string[]) => void
  /** 人工确认厂商侧没有产出；结果未知的素材只能这样解除阻塞 */
  onAbandon: (clip: VideoClip) => void
  /** 正在提交处置的素材 id */
  abandoningId?: string
}

export function ClipProgressTable({
  clips,
  models,
  selected,
  selectionDisabled,
  onSelectionChange,
  onAbandon,
  abandoningId,
}: ClipProgressTableProps): React.JSX.Element {
  return (
    <Table
      size="small"
      scroll={{ x: 640 }}
      rowKey="id"
      pagination={false}
      dataSource={latestClips(clips)}
      columns={[
        { title: '镜头', dataIndex: 'shotIndex', render: (index: number) => clipShotLabel(index) },
        {
          title: '状态',
          key: 'status',
          render: (_, clip) => (
            <Flex vertical gap={4}>
              <Tag>{CLIP_STATUS_LABELS[clip.status]}</Tag>
              {clip.error && <Typography.Text type="danger">{clip.error}</Typography.Text>}
            </Flex>
          ),
        },
        { title: '规格', key: 'spec', render: (_, clip) => formatClipSpec(clip, models) },
        {
          title: '声音',
          key: 'audio',
          render: (_, clip) => (
            <Tag color={clip.audio ? 'blue' : 'default'}>{clipAudioLabel(clip.audio)}</Tag>
          ),
        },
        {
          title: '素材',
          key: 'preview',
          render: (_, clip) =>
            clip.mediaUrl ? (
              <a href={clip.mediaUrl} target="_blank" rel="noreferrer">
                预览片段
              </a>
            ) : (
              '—'
            ),
        },
        {
          title: '重新生成',
          key: 'retry',
          render: (_, clip) => (
            <Checkbox
              checked={selected.includes(clip.id)}
              disabled={selectionDisabled || !canRegenerateClip(clip)}
              onChange={event =>
                onSelectionChange(
                  event.target.checked
                    ? [...selected, clip.id]
                    : selected.filter(id => id !== clip.id),
                )
              }
            >
              再次计费
            </Checkbox>
          ),
        },
        {
          title: '处置',
          key: 'abandon',
          render: (_, clip) =>
            clip.status === VideoClipStatus.UNKNOWN ? (
              <Popconfirm
                title="确认厂商侧没有生成这段素材？"
                description="确认后该素材标记为失败，可以重新生成；如果厂商实际已生成，仍可能被计费。"
                okText="确认未生成"
                cancelText="取消"
                onConfirm={() => onAbandon(clip)}
              >
                <Button size="small" danger loading={abandoningId === clip.id}>
                  确认未生成
                </Button>
              </Popconfirm>
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}
