/**
 * @file 镜头素材进度表
 * @description 按镜头列出最新一次生成的素材（整段一次生成的素材显示为“整段”）：状态与失败原因、规格、是否带原生声音（有声/静音）、片段预览、逐镜头分镜参考图/首帧（上传/AI 生成/预览/删除，仅逐镜头拆分时可用）、勾选再次付费重新生成、任意状态分镜单独重新生成，以及结果待核对素材的人工处置入口。表格支持按住 Shift 滚动滚轮做横向滚动。
 */
import { type VideoClip, VideoClipStatus, type VideoShotReference } from '@knowframe/shared'
import { Button, Checkbox, Flex, Popconfirm, Table, Tag, Typography } from 'antd'
import { useEffect, useRef } from 'react'
import {
  canRegenerateClip,
  canRetryClip,
  clipAudioLabel,
  type ClipModelCatalog,
  CLIP_STATUS_LABELS,
  clipShotLabel,
  formatClipSpec,
  latestClips,
} from '../video-clips'
import { shotReferenceOf } from '../shot-references'
import { ShotReferenceCell } from './ShotReferenceCell'

interface ClipProgressTableProps {
  clips: VideoClip[]
  /** 逐镜头分镜参考图（只返回已有记录的镜头），用于「参考图/首帧」列；整段生成不可用 */
  shotReferences: VideoShotReference[]
  /** 是否逐镜头拆分生成；整段一次生成不提供分镜参考图 */
  perShot: boolean
  /** 参考图/首帧列是否禁止修改（生成或审核执行中） */
  referenceDisabled: boolean
  /** 模型设置目录，用于把模型标识显示为展示名；历史标识不在目录中时显示标识本身 */
  models?: ClipModelCatalog
  selected: string[]
  /** 不可勾选重新生成（表单禁用或视频生成服务未配置） */
  selectionDisabled: boolean
  onSelectionChange: (ids: string[]) => void
  /** 单个分镜重新生成 */
  onRetry: (clip: VideoClip) => void
  /** 人工确认厂商侧没有产出；结果未知的素材只能这样解除阻塞 */
  onAbandon: (clip: VideoClip) => void
  /** 正在提交处置的素材 id */
  abandoningId?: string
}

export function ClipProgressTable(props: ClipProgressTableProps): React.JSX.Element {
  const {
    clips,
    shotReferences,
    perShot,
    referenceDisabled,
    models,
    selected,
    selectionDisabled,
    onSelectionChange,
    onRetry,
    onAbandon,
    abandoningId,
  } = props
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const handleWheel = (event: WheelEvent): void => {
      if (!event.shiftKey) return
      const scroller = (element.querySelector('.ant-table-body') ??
        element.querySelector('.ant-table-content')) as HTMLElement | null
      if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 1) return
      scroller.scrollLeft += event.deltaY
      event.preventDefault()
    }
    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [])

  return (
    <div ref={scrollRef}>
      <Table
        size="small"
        scroll={{ x: 1020 }}
        rowKey="id"
        pagination={false}
        dataSource={latestClips(clips)}
        columns={[
          {
            title: '镜头',
            dataIndex: 'shotIndex',
            width: 56,
            render: (index: number) => clipShotLabel(index),
          },
          {
            title: '状态',
            key: 'status',
            width: 150,
            render: (_, clip) => (
              <Flex vertical gap={4}>
                <Tag>{CLIP_STATUS_LABELS[clip.status]}</Tag>
                {clip.error && <Typography.Text type="danger">{clip.error}</Typography.Text>}
              </Flex>
            ),
          },
          {
            title: '规格',
            key: 'spec',
            width: 160,
            render: (_, clip) => formatClipSpec(clip, models),
          },
          {
            title: '参考图/首帧',
            key: 'shotReference',
            width: 200,
            render: (_, clip) =>
              perShot ? (
                <ShotReferenceCell
                  generationId={clip.generationId}
                  shotIndex={clip.shotIndex}
                  reference={shotReferenceOf(shotReferences, clip.shotIndex)}
                  disabled={referenceDisabled}
                />
              ) : (
                '—'
              ),
          },
          {
            title: '声音',
            key: 'audio',
            width: 72,
            render: (_, clip) => (
              <Tag color={clip.audio ? 'blue' : 'default'}>{clipAudioLabel(clip.audio)}</Tag>
            ),
          },
          {
            title: '素材',
            key: 'preview',
            width: 88,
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
            title: '再次计费',
            key: 'reselect',
            width: 96,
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
            title: '重新生成',
            key: 'retry',
            width: 88,
            render: (_, clip) =>
              canRetryClip(clip) ? (
                <Button size="small" disabled={selectionDisabled} onClick={() => onRetry(clip)}>
                  重新生成
                </Button>
              ) : (
                '—'
              ),
          },
          {
            title: '处置',
            key: 'abandon',
            width: 104,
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
    </div>
  )
}