/**
 * @file 配置来源标签
 * @description 用标签展示某项模型配置的实际来源（已保存 / 环境变量 / 默认值），并用悬停说明改动是否真的生效。
 */
import { ModelSettingSource } from '@knowframe/shared'
import { Tag, Tooltip } from 'antd'
import { describeSource } from '../model-settings-form'

const COLORS: Record<ModelSettingSource, string> = {
  database: 'success',
  env: 'gold',
  default: 'default',
}

const HINTS: Record<ModelSettingSource, string> = {
  database: '这一项使用模型设置里保存的值',
  env: '这一项还没有保存过，仍由服务端环境变量决定',
  default: '这一项还没有保存过，使用内置默认值',
}

export function SourceTag({ source }: { source: ModelSettingSource }): React.JSX.Element {
  return (
    <Tooltip title={HINTS[source]}>
      <Tag color={COLORS[source]}>{describeSource(source)}</Tag>
    </Tooltip>
  )
}
