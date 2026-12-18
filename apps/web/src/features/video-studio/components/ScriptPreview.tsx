/**
 * @file 脚本预览
 * @description 展示标题、脚本正文、分镜时间轴（序号、时间范围、场景、出场角色、画面、台词、字幕）与提示词，
 *   便于核对定向优化结果与短剧角色出场；脚本与分镜各自在限定高度内滚动，不随内容把整页拉长。
 */
import type { VideoGeneration, VideoShot } from '@knowframe/shared'
import { Descriptions, Flex, Tag, Typography } from 'antd'
import { formatSec } from '../shots'
import '../video-workflow.css'

/** 单个分镜条目：左侧起始时间刻度，右侧卡片块 */
function ShotItem({ shot, index }: { shot: VideoShot; index: number }): React.JSX.Element {
  return (
    <li className="video-shot-item">
      <Typography.Text className="video-shot-time" type="secondary">
        {formatSec(shot.startSec)}
      </Typography.Text>
      <div className="video-shot-card">
        <Flex gap={8} align="center" wrap>
          <Typography.Text strong>第 {index + 1} 镜</Typography.Text>
          <Typography.Text type="secondary">
            {formatSec(shot.startSec)}–{formatSec(shot.endSec)}
          </Typography.Text>
          {shot.scene && <Tag style={{ marginInlineEnd: 0 }}>{shot.scene}</Tag>}
        </Flex>
        {shot.characterNames?.length ? (
          <Typography.Text className="video-shot-line" type="secondary">
            出场 · {shot.characterNames.join('、')}
          </Typography.Text>
        ) : null}
        <Typography.Paragraph className="video-shot-line" style={{ margin: 0 }}>
          {shot.visual}
        </Typography.Paragraph>
        {shot.dialogue && (
          <Typography.Paragraph className="video-shot-line" style={{ margin: 0 }}>
            台词 · {shot.dialogue}
          </Typography.Paragraph>
        )}
        {shot.caption && (
          <Typography.Paragraph className="video-shot-line" type="secondary" style={{ margin: 0 }}>
            字幕 · {shot.caption}
          </Typography.Paragraph>
        )}
      </div>
    </li>
  )
}

export function ScriptPreview({ generation }: { generation: VideoGeneration }): React.JSX.Element {
  return (
    <Descriptions size="small" column={1} styles={{ label: { width: 76 } }}>
      <Descriptions.Item label="标题">{generation.title || '—'}</Descriptions.Item>
      <Descriptions.Item label="脚本">
        {/* 长脚本限制高度并在卡片内滚动，页面高度不随脚本字数增长 */}
        <div className="page-scroll">
          <Typography.Paragraph className="pre-wrap" style={{ margin: 0 }}>
            {generation.script}
          </Typography.Paragraph>
        </div>
      </Descriptions.Item>
      <Descriptions.Item label="分镜">
        {generation.shots.length ? (
          <ol className="video-shot-timeline page-scroll" aria-label="分镜时间轴">
            {generation.shots.map((shot, index) => (
              <ShotItem key={`${shot.startSec}-${index}`} shot={shot} index={index} />
            ))}
          </ol>
        ) : (
          <Typography.Text type="secondary">还没有分镜</Typography.Text>
        )}
      </Descriptions.Item>
      <Descriptions.Item label="提示词">
        <Typography.Paragraph
          type="secondary"
          ellipsis={{ rows: 2, expandable: 'collapsible' }}
          style={{ margin: 0 }}
        >
          {generation.videoPrompt}
        </Typography.Paragraph>
      </Descriptions.Item>
      {generation.negativePrompt && (
        <Descriptions.Item label="负面提示词">
          <Typography.Paragraph
            type="secondary"
            ellipsis={{ rows: 1, expandable: 'collapsible' }}
            style={{ margin: 0 }}
          >
            {generation.negativePrompt}
          </Typography.Paragraph>
        </Descriptions.Item>
      )}
    </Descriptions>
  )
}
