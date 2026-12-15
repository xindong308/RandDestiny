/**
 * @file 当前生成任务的素材
 * @description 脚本页显示剧本来源、创作想法或自备剧本、画面规格与脚本引擎。
 */
import { PlusOutlined } from '@ant-design/icons'
import {
  Button,
  Card,
  Collapse,
  Descriptions,
  Flex,
  Image,
  Result,
  Skeleton,
  Tag,
  Typography,
} from 'antd'
import { formatDateTime } from '@/lib/format'
import { ApiError, getErrorMessage } from '@/lib/request'
import { useVideoGeneration, useVideoStudioMeta } from '../api/video-studio.api'
import { resolveEngineLabel } from '../generation-status'
import { ASPECT_RATIO_LABELS } from '../publish-options'
import { formatDramaSummary } from '../drama-preset-form'

interface GenerationBriefProps {
  generationId: string
  onNew: () => void
}

export function GenerationBrief({ generationId, onNew }: GenerationBriefProps): React.JSX.Element {
  const { data: generation, isLoading, error } = useVideoGeneration(generationId)
  const { data: meta } = useVideoStudioMeta()
  const newButton = (
    <Button size="small" icon={<PlusOutlined />} onClick={onNew}>
      新建生成任务
    </Button>
  )

  if (!generation) {
    const notFound = error instanceof ApiError && (error.status === 404 || error.status === 400)
    return (
      <Card title="当前任务" size="small" extra={newButton}>
        {isLoading ? (
          <Skeleton active paragraph={{ rows: 5 }} />
        ) : (
          <Result
            status={notFound ? '404' : 'error'}
            title={notFound ? '生成记录不存在' : getErrorMessage(error)}
          />
        )}
      </Card>
    )
  }

  const title = generation.title?.trim() || '未命名任务'

  return (
    <Card
      size="small"
      extra={newButton}
      title={
        <Flex gap={8} align="center" style={{ minWidth: 0 }}>
          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
            当前任务
          </Tag>
          <Typography.Text strong ellipsis={{ tooltip: title }}>
            {title}
          </Typography.Text>
        </Flex>
      }
    >
      <Descriptions size="small" column={1} styles={{ label: { width: 76 } }}>
        <Descriptions.Item label="剧本来源">
          {generation.userScript ? '自备剧本' : 'AI 创作'}
        </Descriptions.Item>
        <Descriptions.Item label="创作想法">
          {generation.inputText ? (
            <Typography.Paragraph
              className="pre-wrap"
              ellipsis={{ rows: 6, expandable: 'collapsible' }}
              style={{ margin: 0 }}
            >
              {generation.inputText}
            </Typography.Paragraph>
          ) : (
            <Typography.Text type="secondary">未填写</Typography.Text>
          )}
        </Descriptions.Item>
        {generation.userScript && (
          <Descriptions.Item label="剧本">
            <Typography.Paragraph
              className="pre-wrap"
              ellipsis={{ rows: 6, expandable: 'collapsible' }}
              style={{ margin: 0 }}
            >
              {generation.userScript}
            </Typography.Paragraph>
          </Descriptions.Item>
        )}
        <Descriptions.Item label="参考图片">
          {generation.imageUrl ? (
            <Image src={generation.imageUrl} alt="参考图片" width={96} />
          ) : (
            <Typography.Text type="secondary">未上传</Typography.Text>
          )}
        </Descriptions.Item>
        {generation.drama && (
          <Descriptions.Item label="短剧配置">
            {formatDramaSummary(generation.drama)}
          </Descriptions.Item>
        )}
        {generation.drama?.coreConflict && (
          <Descriptions.Item label="核心冲突">{generation.drama.coreConflict}</Descriptions.Item>
        )}
        {generation.characters.length > 0 && (
          <Descriptions.Item label="剧情角色">
            {generation.characters.map(character => character.name).join('、')}
          </Descriptions.Item>
        )}
        <Descriptions.Item label="画面风格">
          {generation.visualStyle || <Typography.Text type="secondary">不限</Typography.Text>}
        </Descriptions.Item>
        <Descriptions.Item label="规格">
          {generation.durationSec} 秒 · {ASPECT_RATIO_LABELS[generation.aspectRatio]}
        </Descriptions.Item>

        <Descriptions.Item label="创建于">{formatDateTime(generation.createdAt)}</Descriptions.Item>
      </Descriptions>
      <Collapse
        ghost
        size="small"
        items={[
          {
            key: 'details',
            label: '详细信息',
            children: (
              <Descriptions size="small" column={1}>
                <Descriptions.Item label="脚本引擎">
                  {resolveEngineLabel(generation.scriptEngine, meta?.scriptEngine) ?? '—'}
                </Descriptions.Item>
              </Descriptions>
            ),
          },
        ]}
      />
    </Card>
  )
}
