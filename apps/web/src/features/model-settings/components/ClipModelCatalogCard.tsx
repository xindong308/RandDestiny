/**
 * @file 镜头模型目录分区
 * @description 用表格展示可选的镜头生成模型（标识、展示名、支持的画质）及其来源；内置条目不可删除，可新增与删除自定义条目。新增条目需与服务端 ComfyUI 工作流支持的模型标识一致。
 */
import type { ModelSettingSource, VideoClipModelEntryInput } from '@knowframe/shared'
import { Button, Flex, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { PlusOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { type ClipModelFormRow, isBuiltinClipModel } from '../model-settings-form'
import { AddClipModelModal } from './AddClipModelModal'
import { SourceTag } from './SourceTag'

interface ClipModelCatalogCardProps {
  rows: ClipModelFormRow[]
  source: ModelSettingSource
  onAdd: (entry: VideoClipModelEntryInput) => void
  onRemove: (id: string) => void
}

export function ClipModelCatalogCard({
  rows,
  source,
  onAdd,
  onRemove,
}: ClipModelCatalogCardProps): React.JSX.Element {
  const [adding, setAdding] = useState(false)

  const columns: ColumnsType<ClipModelFormRow> = [
    {
      title: '模型标识',
      dataIndex: 'id',
      render: (id: string) => <Typography.Text code>{id}</Typography.Text>,
    },
    { title: '展示名', dataIndex: 'label' },
    {
      title: '支持的画质',
      dataIndex: 'resolutions',
      render: (resolutions: ClipModelFormRow['resolutions']) =>
        resolutions.length > 0 ? (
          <Flex gap={4} wrap>
            {resolutions.map(resolution => (
              <Tag key={resolution}>{resolution}</Tag>
            ))}
          </Flex>
        ) : (
          <Typography.Text type="danger">未选择</Typography.Text>
        ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_, row) =>
        isBuiltinClipModel(row.id) ? (
          <Tag>内置</Tag>
        ) : (
          <Button type="link" danger size="small" onClick={() => onRemove(row.id)}>
            删除
          </Button>
        ),
    },
  ]

  return (
    <section className="model-section">
      <div className="model-section-head">
        <span className="model-section-no">03</span>
        <span className="model-section-title">镜头模型目录</span>
        <span className="model-section-side">
          <SourceTag source={source} />
          <Button size="small" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            新增模型
          </Button>
        </span>
      </div>
      <div className="model-section-body">
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={rows}
          columns={columns}
          locale={{ emptyText: '目录为空，至少需要保留一个模型才能生成镜头。' }}
        />
        <div className="model-hint" style={{ marginTop: 12 }}>
          新增的模型会出现在生成视频页的模型选项里；只支持部分画质时，其他画质会被禁用。
        </div>
      </div>
      <AddClipModelModal
        open={adding}
        existingIds={rows.map(row => row.id)}
        onSubmit={entry => {
          onAdd(entry)
          setAdding(false)
        }}
        onClose={() => setAdding(false)}
      />
    </section>
  )
}
