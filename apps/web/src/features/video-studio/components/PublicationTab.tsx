/**
 * @file “发布与数据”标签页
 * @description 展示成片发布登记记录与人工填报的数据：顶部汇总卡片，表格按平台筛选并按最近登记 / 播放 / 互动率排序，展开行查看单条趋势；支持单条人工填报播放与互动数据（写入趋势快照）、打开平台链接。可由“视频列表”或发布对话框带上成片筛选进入。
 */
import { ReloadOutlined } from '@ant-design/icons'
import {
  findPublishMarket,
  PUBLISH_PLATFORMS,
  type PublishPlatform,
  type VideoPublication,
  VideoPublicationSort,
  type VideoPublicationMetrics,
} from '@knowframe/shared'
import {
  Alert,
  App,
  Button,
  Card,
  Flex,
  Form,
  InputNumber,
  Modal,
  Select,
  Slider,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { EMPTY_VALUE, formatCompactNumber, formatDateTime } from '@/lib/format'
import { getErrorMessage } from '@/lib/request'
import {
  type PublicationFilters,
  useUpdateVideoPublicationMetrics,
  useVideoPublications,
  useVideoPublicationStats,
} from '../api/video-publication.api'
import { buildMetricsRequest, formatPercent, placementLabel } from '../video-publication'
import { PublicationStatsCards } from './PublicationStatsCards'
import { PublicationTrendPanel } from './PublicationTrendPanel'

const PAGE_SIZE = 20

const SORT_OPTIONS = [
  { value: VideoPublicationSort.RECENT, label: '最近登记' },
  { value: VideoPublicationSort.VIEWS, label: '播放量' },
  { value: VideoPublicationSort.ENGAGEMENT, label: '互动率' },
]

const PLATFORM_OPTIONS = PUBLISH_PLATFORMS.map(item => ({ value: item.id, label: item.label }))

interface PublicationTabProps {
  renderId: string | undefined
  onClearRender: () => void
}

type MetricsFormValues = Omit<VideoPublicationMetrics, 'engagementRate'>

/** 填报平台数据的弹窗：播放、互动、时长与完播率，互动率由服务端计算 */
function MetricsModal({
  publication,
  onClose,
}: {
  publication: VideoPublication | undefined
  onClose: () => void
}): React.JSX.Element {
  const { message } = App.useApp()
  const [form] = Form.useForm<MetricsFormValues>()
  const update = useUpdateVideoPublicationMetrics()

  const handleFinish = async (values: MetricsFormValues): Promise<void> => {
    if (!publication) return
    const built = buildMetricsRequest(values)
    if (!built.ok) {
      message.warning(built.error)
      return
    }
    try {
      await update.mutateAsync({ id: publication.id, body: built.value })
      message.success('已填报数据并记录趋势')
      onClose()
    } catch (error) {
      message.error(`填报失败：${getErrorMessage(error)}`)
    }
  }

  return (
    <Modal
      title={publication ? `填报数据：${publication.title?.trim() || publication.placement}` : ''}
      open={Boolean(publication)}
      width={520}
      destroyOnHidden
      onCancel={onClose}
      footer={null}
    >
      {publication && (
        <Form<MetricsFormValues>
          form={form}
          layout="vertical"
          initialValues={{
            views: publication.metrics?.views ?? 0,
            likes: publication.metrics?.likes ?? 0,
            comments: publication.metrics?.comments ?? 0,
            shares: publication.metrics?.shares ?? 0,
            saves: publication.metrics?.saves ?? 0,
            followersGained: publication.metrics?.followersGained ?? 0,
            avgWatchSec: publication.metrics?.avgWatchSec ?? 0,
            completionRate: publication.metrics?.completionRate ?? 0,
          }}
          onFinish={handleFinish}
        >
          <Flex gap={12} wrap>
            <Form.Item name="views" label="播放量" rules={[{ required: true }]}>
              <InputNumber min={0} precision={0} style={{ width: 120 }} />
            </Form.Item>
            <Form.Item name="likes" label="点赞" rules={[{ required: true }]}>
              <InputNumber min={0} precision={0} style={{ width: 120 }} />
            </Form.Item>
            <Form.Item name="comments" label="评论" rules={[{ required: true }]}>
              <InputNumber min={0} precision={0} style={{ width: 120 }} />
            </Form.Item>
          </Flex>
          <Flex gap={12} wrap>
            <Form.Item name="shares" label="分享" rules={[{ required: true }]}>
              <InputNumber min={0} precision={0} style={{ width: 120 }} />
            </Form.Item>
            <Form.Item name="saves" label="收藏" rules={[{ required: true }]}>
              <InputNumber min={0} precision={0} style={{ width: 120 }} />
            </Form.Item>
            <Form.Item name="followersGained" label="新增粉丝" rules={[{ required: true }]}>
              <InputNumber min={0} precision={0} style={{ width: 120 }} />
            </Form.Item>
          </Flex>
          <Flex gap={12} wrap>
            <Form.Item name="avgWatchSec" label="平均观看时长（秒）" rules={[{ required: true }]}>
              <InputNumber min={0} style={{ width: 160 }} />
            </Form.Item>
          </Flex>
          <Form.Item name="completionRate" label="完播率">
            <Slider min={0} max={1} step={0.01} marks={{ 0: '0%', 0.5: '50%', 1: '100%' }} />
          </Form.Item>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 12, display: 'block', marginBottom: 12 }}
          >
            互动率 =（点赞 + 评论 + 分享 + 收藏）/
            播放，由系统自动计算；每次填报都会记录一个趋势点。
          </Typography.Text>
          <Flex justify="end" gap={8}>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" htmlType="submit" loading={update.isPending}>
              保存数据
            </Button>
          </Flex>
        </Form>
      )}
    </Modal>
  )
}

export function PublicationTab({
  renderId,
  onClearRender,
}: PublicationTabProps): React.JSX.Element {
  const [page, setPage] = useState(1)
  const [platform, setPlatform] = useState<PublishPlatform>()
  const [sort, setSort] = useState<VideoPublicationSort>(VideoPublicationSort.RECENT)
  // 只看某条成片时列表范围变小，回到第一页，避免停在超出新列表的页码
  const [filteredRenderId, setFilteredRenderId] = useState(renderId)
  if (filteredRenderId !== renderId) {
    setFilteredRenderId(renderId)
    setPage(1)
  }
  const filters: PublicationFilters = { platform, renderId }
  const list = useVideoPublications({ ...filters, sort, page, pageSize: PAGE_SIZE })
  const stats = useVideoPublicationStats(filters)
  const [editing, setEditing] = useState<VideoPublication>()

  const changeFilter =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value)
      setPage(1)
    }

  const metricColumn = (
    title: string,
    pick: (publication: VideoPublication) => number | undefined,
  ) => ({
    title,
    key: title,
    width: 80,
    align: 'right' as const,
    render: (_: unknown, publication: VideoPublication) => formatCompactNumber(pick(publication)),
  })

  const columns: ColumnsType<VideoPublication> = [
    {
      title: '视频',
      key: 'title',
      ellipsis: true,
      render: (_, publication) => (
        <strong>
          {publication.title?.trim() || `未命名视频 ${publication.renderId.slice(0, 8)}`}
        </strong>
      ),
    },
    {
      title: '投放位置',
      dataIndex: 'placement',
      width: 190,
      render: (_, publication) => placementLabel(publication.placement),
    },
    {
      title: '市场',
      dataIndex: 'market',
      width: 90,
      render: (_, publication) =>
        findPublishMarket(publication.market)?.label ?? publication.market,
    },
    {
      title: '发布时间',
      dataIndex: 'publishedAt',
      width: 170,
      render: (value: string | null) => (value ? formatDateTime(value) : EMPTY_VALUE),
    },
    metricColumn('播放', p => p.metrics?.views),
    metricColumn('点赞', p => p.metrics?.likes),
    metricColumn('评论', p => p.metrics?.comments),
    metricColumn('分享', p => p.metrics?.shares),
    {
      title: '互动率',
      key: 'engagementRate',
      width: 80,
      align: 'right',
      render: (_, p) => formatPercent(p.metrics?.engagementRate, 2),
    },
    {
      title: '完播率',
      key: 'completionRate',
      width: 80,
      align: 'right',
      render: (_, p) => formatPercent(p.metrics?.completionRate),
    },
    {
      title: '数据更新',
      dataIndex: 'metricsUpdatedAt',
      width: 170,
      render: (value: string | null) => (value ? formatDateTime(value) : EMPTY_VALUE),
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_, publication) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => setEditing(publication)}>
            填报数据
          </Button>
          {publication.externalUrl && (
            <Typography.Link href={publication.externalUrl} target="_blank">
              打开
            </Typography.Link>
          )}
        </Space>
      ),
    },
  ]

  const error = list.error ?? stats.error

  return (
    <Flex vertical gap={12}>
      <PublicationStatsCards stats={stats.data} loading={stats.isLoading} />
      <Card
        size="small"
        title="发布登记记录"
        extra={
          <Space wrap>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={() => void Promise.all([list.refetch(), stats.refetch()])}
            >
              刷新列表
            </Button>
          </Space>
        }
      >
        <Flex vertical gap={12}>
          <Flex gap={8} wrap align="center">
            <Select
              allowClear
              placeholder="全部平台"
              style={{ width: 140 }}
              value={platform}
              options={PLATFORM_OPTIONS}
              onChange={changeFilter(setPlatform)}
            />
            <Select
              style={{ width: 140 }}
              value={sort}
              options={SORT_OPTIONS.map(option => ({ ...option, label: `按${option.label}` }))}
              onChange={changeFilter(setSort)}
            />
            {renderId && (
              <Tag closable onClose={onClearRender} color="geekblue">
                只看成片 {renderId.slice(0, 8)}
              </Tag>
            )}
          </Flex>
          {error && (
            <Alert type="error" showIcon title={`读取发布数据失败：${getErrorMessage(error)}`} />
          )}
          <Table
            rowKey="id"
            size="small"
            columns={columns}
            dataSource={list.data?.items}
            loading={list.isFetching && !list.data}
            scroll={{ x: 1400 }}
            expandable={{
              expandedRowRender: publication => <PublicationTrendPanel publication={publication} />,
            }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total: list.data?.total ?? 0,
              onChange: setPage,
              showSizeChanger: false,
            }}
            locale={{
              emptyText:
                '还没有发布登记。在“视频列表”或生成结果中点击“登记发布”，把发布到抖音的视频链接登记进来。',
            }}
          />
        </Flex>
      </Card>
      <MetricsModal publication={editing} onClose={() => setEditing(undefined)} />
    </Flex>
  )
}
