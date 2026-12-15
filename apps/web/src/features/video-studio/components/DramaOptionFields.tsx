/**
 * @file 短剧模式选项字段
 * @description 想法模式下的短剧核心冲突一句话与结尾引导；情绪基调、叙事人称与叙事节奏默认折叠在“高级设置”里，默认值由题材带出。面板强制渲染，保证折叠时字段仍随表单提交。需放在 Form 内使用。
 */
import {
  VIDEO_DRAMA_ENDING_CTAS,
  VIDEO_DRAMA_MOODS,
  VIDEO_DRAMA_NARRATIVE_PERSONS,
  VIDEO_DRAMA_PACES,
  VIDEO_MAX_DRAMA_CONFLICT,
  type VideoDramaOptionLabel,
} from '@knowframe/shared'
import { Collapse, Form, Input, Radio, Tooltip } from 'antd'

function toOptions<T extends string>(
  items: readonly VideoDramaOptionLabel<T>[],
): { value: T; label: React.ReactNode }[] {
  return items.map(item => ({
    value: item.id,
    label: <Tooltip title={item.hint}>{item.label}</Tooltip>,
  }))
}

function AdvancedFields(): React.JSX.Element {
  return (
    <>
      <Form.Item name="mood" label="情绪基调">
        <Radio.Group optionType="button" options={toOptions(VIDEO_DRAMA_MOODS)} />
      </Form.Item>
      <Form.Item name="narrativePerson" label="叙事人称">
        <Radio.Group optionType="button" options={toOptions(VIDEO_DRAMA_NARRATIVE_PERSONS)} />
      </Form.Item>
      <Form.Item name="pace" label="叙事节奏" style={{ marginBottom: 0 }}>
        <Radio.Group optionType="button" options={toOptions(VIDEO_DRAMA_PACES)} />
      </Form.Item>
    </>
  )
}

export function DramaOptionFields(): React.JSX.Element {
  return (
    <>
      <Form.Item
        name="coreConflict"
        label="核心冲突（可选）"
        extra="一句话说清这集的主要冲突；留空时由 Agent 按题材自拟。"
      >
        <Input.TextArea
          rows={2}
          showCount
          maxLength={VIDEO_MAX_DRAMA_CONFLICT}
          placeholder="例如：转学生发现晚自习后教室每晚都会消失一个人"
        />
      </Form.Item>
      <Form.Item name="ctaId" label="结尾引导">
        <Radio.Group optionType="button" options={toOptions(VIDEO_DRAMA_ENDING_CTAS)} />
      </Form.Item>
      <Collapse
        size="small"
        style={{ marginBottom: 16 }}
        items={[
          {
            key: 'advanced',
            label: '高级设置',
            forceRender: true,
            children: <AdvancedFields />,
          },
        ]}
      />
    </>
  )
}
