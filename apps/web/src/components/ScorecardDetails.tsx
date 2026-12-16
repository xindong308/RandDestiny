/**
 * @file bot 评分表详情
 * @description 展示一份已完成的评分表：结论、总分、校验 bot 与时间、总结、各维度分数与评语、问题列表（按严重程度排序）。
 */
import type { Scorecard } from '@knowframe/shared'
import { Flex, Progress, Table, Tag, theme, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { formatDateTime } from '@/lib/format'
import {
  formatDimensionScore,
  formatTotalScore,
  getDimensionDescription,
  getDimensionPercent,
  getDimensionStatus,
  SEVERITY_META,
  sortIssues,
  VERDICT_META,
} from './scorecard'

type Dimension = Scorecard['dimensions'][number]
type Issue = Scorecard['issues'][number]

const ISSUE_COLUMNS: ColumnsType<Issue> = [
  {
    title: '严重程度',
    dataIndex: 'severity',
    width: 90,
    render: (severity: Issue['severity']) => (
      <Tag color={SEVERITY_META[severity].color}>{SEVERITY_META[severity].label}</Tag>
    ),
  },
  { title: '类型', dataIndex: 'type', width: 110 },
  { title: '描述', dataIndex: 'description' },
  {
    title: '定位',
    dataIndex: 'ref',
    width: 100,
    render: (ref: string | null) => ref ?? '—',
  },
]

export function ScorecardDetails({ scorecard }: { scorecard: Scorecard }): React.JSX.Element {
  const verdict = VERDICT_META[scorecard.verdict]
  const { token } = theme.useToken()
  // 结论色只用于打底与描边，文字仍用主文字色，保证在浅底上的对比度
  const surface =
    verdict.color === 'error'
      ? { background: token.colorErrorBg, borderColor: token.colorErrorBorder }
      : verdict.color === 'warning'
        ? { background: token.colorWarningBg, borderColor: token.colorWarningBorder }
        : { background: token.colorSuccessBg, borderColor: token.colorSuccessBorder }

  const dimensionColumns: ColumnsType<Dimension> = [
    {
      title: '维度',
      dataIndex: 'label',
      width: 110,
      render: (label: string, item) => {
        const description = getDimensionDescription(scorecard.subject, item.key)
        return description ? <Tooltip title={description}>{label}</Tooltip> : label
      },
    },
    {
      title: '分数',
      dataIndex: 'score',
      width: 160,
      render: (score: number) => (
        <Progress
          size="small"
          percent={getDimensionPercent(score)}
          status={getDimensionStatus(score)}
          format={() => formatDimensionScore(score)}
        />
      ),
    },
    { title: '评语', dataIndex: 'comment', render: (comment: string) => comment || '—' },
  ]

  return (
    <Flex vertical gap={12}>
      <Flex
        gap={16}
        align="center"
        wrap
        style={{
          padding: '12px 16px',
          borderRadius: 12,
          border: '1px solid',
          ...surface,
        }}
      >
        <Flex vertical gap={0}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            总分
          </Typography.Text>
          <Typography.Text
            strong
            style={{ fontSize: 26, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}
          >
            {formatTotalScore(scorecard.score)}
          </Typography.Text>
        </Flex>
        <Flex vertical gap={4}>
          <Tag color={verdict.color} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
            {verdict.label}
          </Tag>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {scorecard.reviewer.label} · {formatDateTime(scorecard.reviewedAt)}
          </Typography.Text>
        </Flex>
      </Flex>
      {scorecard.summary && (
        <Typography.Paragraph className="pre-wrap" style={{ margin: 0 }}>
          {scorecard.summary}
        </Typography.Paragraph>
      )}
      <Table
        rowKey="key"
        size="small"
        columns={dimensionColumns}
        dataSource={scorecard.dimensions}
        pagination={false}
      />
      <Typography.Text strong>问题（{scorecard.issues.length}）</Typography.Text>
      <Table
        rowKey={(_, index) => String(index)}
        size="small"
        columns={ISSUE_COLUMNS}
        dataSource={sortIssues(scorecard.issues)}
        pagination={false}
        locale={{ emptyText: '未发现问题' }}
      />
    </Flex>
  )
}
