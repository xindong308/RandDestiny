/**
 * @file 画面风格字段
 * @description 新建生成任务表单中的“画面风格”输入：可选择 shared 中的预设或手动填写，不填由 Agent 按题材与内容决定；只影响镜头、光线、色调与质感。需放在 Form 内使用。
 */
import { VIDEO_MAX_STYLE, VIDEO_VISUAL_STYLE_PRESETS } from '@knowframe/shared'
import { AutoComplete, Form } from 'antd'

const VISUAL_STYLE_OPTIONS = VIDEO_VISUAL_STYLE_PRESETS.map(preset => ({
  value: preset.label,
  label: preset.label,
}))

export function GenerationStyleFields(): React.JSX.Element {
  return (
    <Form.Item
      name="visualStyle"
      label="画面风格（可选）"
      tooltip="镜头、光线、色调与质感；可选择预设或手动填写，不填由 Agent 决定"
    >
      <AutoComplete
        allowClear
        options={VISUAL_STYLE_OPTIONS}
        maxLength={VIDEO_MAX_STYLE}
        placeholder="如：电影感、明亮清新"
      />
    </Form.Item>
  )
}
