/**
 * @file 脚本创作依据
 * @description 按需展开脚本的开场钩子与创作思路；旧任务或 Agent 未给出时提示缺失。
 */
import type { VideoGeneration } from '@knowframe/shared'
import { Collapse, Flex, Typography } from 'antd'

function CreativeBasis({ generation }: { generation: VideoGeneration }): React.JSX.Element {
  const basis = generation.creativeBasis
  if (!basis) {
    return <Typography.Text type="secondary">Agent 没有给出创作依据</Typography.Text>
  }
  return (
    <Flex vertical gap={6}>
      <Typography.Text>
        <Typography.Text strong>开场钩子：</Typography.Text>
        {basis.hookPattern || '—'}
      </Typography.Text>
      <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
        <Typography.Text strong>创作思路：</Typography.Text>
        {basis.rationale || '—'}
      </Typography.Paragraph>
    </Flex>
  )
}

export function ScriptCreativeBasis({
  generation,
}: {
  generation: VideoGeneration
}): React.JSX.Element {
  return (
    <Collapse
      size="small"
      items={[
        {
          key: 'basis',
          label: '创作依据',
          children: <CreativeBasis generation={generation} />,
        },
      ]}
    />
  )
}
