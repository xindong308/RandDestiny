/**
 * @file 模型列表分区
 * @description 展示模型条目的类型、展示名、厂商模型 ID、API 格式、请求地址与密钥状态；支持新增、编辑、测试与删除，删除只影响后续任务，历史记录保留模型标识。
 */
import { Button, Flex, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { PlusOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { ModelEndpointMode, ModelKind } from '@knowframe/shared'
import type { ModelFormValues } from '../model-settings-form'
import { apiFormatLabel, hasUsableKey, modelKindLabel } from '../model-settings-form'
import { AddModelModal } from './AddModelModal'

interface ModelCatalogCardProps {
  models: ModelFormValues[]
  testingId: string | null
  onAdd: (model: ModelFormValues) => void
  onUpdate: (model: ModelFormValues) => void
  onRemove: (id: string) => void
  onTest: (id: string) => void
}

const KIND_COLOR: Record<ModelKind, string> = {
  [ModelKind.LLM]: 'blue',
  [ModelKind.IMAGE]: 'purple',
  [ModelKind.VIDEO]: 'green',
  [ModelKind.MULTIMODAL]: 'cyan',
}

export function ModelCatalogCard({
  models,
  testingId,
  onAdd,
  onUpdate,
  onRemove,
  onTest,
}: ModelCatalogCardProps): React.JSX.Element {
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<ModelFormValues | null>(null)

  const columns: ColumnsType<ModelFormValues> = [
    {
      title: '模型',
      key: 'model',
      render: (_, row) => (
        <Flex vertical gap={2}>
          <Flex gap={6} align="center">
            <span>{row.label}</span>
            <Tag color={KIND_COLOR[row.kind]}>{modelKindLabel(row.kind)}</Tag>
          </Flex>
          <Typography.Text code>{row.model}</Typography.Text>
        </Flex>
      ),
    },
    {
      title: '标识',
      dataIndex: 'id',
      render: (id: string) => <Typography.Text code>{id}</Typography.Text>,
    },
    {
      title: 'API 格式与地址',
      key: 'endpoint',
      render: (_, row) => (
        <Flex vertical gap={2}>
          <span>{apiFormatLabel(row.apiFormat)}</span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {row.endpoint}
            {row.endpointMode === ModelEndpointMode.BASE ? '（基址）' : '（完整 URL）'}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      title: '密钥',
      key: 'apiKey',
      width: 100,
      render: (_, row) =>
        hasUsableKey(row) ? <Tag color="green">已配置</Tag> : <Tag color="orange">未填写</Tag>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_, row) => (
        <Flex gap={4}>
          <Button
            type="link"
            size="small"
            loading={testingId === row.id}
            onClick={() => onTest(row.id)}
          >
            测试
          </Button>
          <Button type="link" size="small" onClick={() => setEditing(row)}>
            编辑
          </Button>
          <Button type="link" danger size="small" onClick={() => onRemove(row.id)}>
            删除
          </Button>
        </Flex>
      ),
    },
  ]

  return (
    <section className="model-section">
      <div className="model-section-head">
        <span className="model-section-no">01</span>
        <span className="model-section-title">模型列表</span>
        <span className="model-section-side">
          <Button size="small" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            自定义模型
          </Button>
        </span>
      </div>
      <div className="model-section-body">
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={models}
          columns={columns}
          locale={{ emptyText: '还没有模型。点击右上角「自定义模型」填写请求地址与 API key。' }}
        />
        <div className="model-hint" style={{ marginTop: 12 }}>
          每个模型自带 API 格式、请求地址与独立密钥；删除只影响后续任务，历史素材保留提交时的模型标识。
        </div>
      </div>
      <AddModelModal
        open={adding || Boolean(editing)}
        mode={editing ? 'edit' : 'create'}
        {...(editing ? { initial: editing } : {})}
        existingIds={models.filter(model => model.id !== editing?.id).map(model => model.id)}
        onSubmit={model => {
          if (editing) onUpdate(model)
          else onAdd(model)
          setAdding(false)
          setEditing(null)
        }}
        onClose={() => {
          setAdding(false)
          setEditing(null)
        }}
      />
    </section>
  )
}
