/**
 * @file 脚本预览
 * @description 展示标题、正文、分镜编号、场景、出场角色、台词、字幕与画面提示词，便于核对定向优化的结果与短剧的角色出场。
 */
import type { VideoGeneration } from '@knowframe/shared'
import { Descriptions, List, Typography } from 'antd'
import { formatSec } from '../shots'

export function ScriptPreview({ generation }: { generation: VideoGeneration }): React.JSX.Element {
  return (
    <Descriptions size="small" column={1} styles={{ label: { width: 76 } }}>
      <Descriptions.Item label="标题">{generation.title || '—'}</Descriptions.Item>
      <Descriptions.Item label="脚本">
        <Typography.Paragraph
          className="pre-wrap"
          ellipsis={{ rows: 6, expandable: 'collapsible' }}
          style={{ margin: 0 }}
        >
          {generation.script}
        </Typography.Paragraph>
      </Descriptions.Item>
      <Descriptions.Item label="分段">
        <List
          size="small"
          style={{ width: '100%' }}
          dataSource={generation.shots}
          renderItem={(shot, index) => (
            <List.Item style={{ paddingInline: 0 }}>
              <div>
                <Typography.Text strong>第 {index + 1} 镜 </Typography.Text>
                <Typography.Text type="secondary">
                  {formatSec(shot.startSec)}–{formatSec(shot.endSec)}
                </Typography.Text>
                {shot.scene && (
                  <div>
                    <Typography.Text type="secondary">场景 · {shot.scene}</Typography.Text>
                  </div>
                )}
                {shot.characterNames?.length ? (
                  <div>
                    <Typography.Text type="secondary">
                      出场 · {shot.characterNames.join('、')}
                    </Typography.Text>
                  </div>
                ) : null}
                <div>{shot.visual}</div>
                {shot.dialogue && (
                  <div>
                    <Typography.Text>台词 · {shot.dialogue}</Typography.Text>
                  </div>
                )}
                {shot.caption && (
                  <Typography.Text type="secondary">字幕 · {shot.caption}</Typography.Text>
                )}
              </div>
            </List.Item>
          )}
        />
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
