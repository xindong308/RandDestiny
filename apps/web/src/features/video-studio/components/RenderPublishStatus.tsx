/**
 * @file 成片发布登记状态
 * @description 成片列表中一行成片的登记状态标签（未登记发布 / 已登记 n 处），悬停查看各投放位置的登记状态；数据与发布对话框共用该成片的发布记录查询。
 */
import { Tag, Tooltip } from 'antd'
import { useRenderPublications } from '../api/video-publication.api'
import {
  placementLabel,
  publicationStatusBadge,
  summarizeRenderPublications,
} from '../video-publication'

export function RenderPublishStatus({ renderId }: { renderId: string }): React.JSX.Element {
  const { data, isLoading, error } = useRenderPublications(renderId)
  if (isLoading) return <Tag>读取中…</Tag>
  if (error || !data) return <Tag>—</Tag>
  const badge = summarizeRenderPublications(data.items)
  const tag = <Tag color={badge.color}>{badge.label}</Tag>
  if (data.items.length === 0) return tag
  return (
    <Tooltip
      title={data.items.map(item => (
        <div key={item.id}>
          {placementLabel(item.placement)}：{publicationStatusBadge(item).label}
        </div>
      ))}
    >
      {tag}
    </Tooltip>
  )
}
