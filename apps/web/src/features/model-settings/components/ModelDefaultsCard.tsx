/**
 * @file 环节默认模型分区
 * @description 为脚本生成、视频分析、角色设定图与镜头生成选择默认模型，并选择默认画质；只列出与环节类型匹配的模型，未配置时显示提示。
 */
import {
  MODEL_SETTING_CAPABILITIES,
  ModelKind,
  ModelSettingCapability,
  type UpdateModelSettingsRequest,
  type VideoClipResolution,
  VideoClipResolution as Resolution,
} from '@knowframe/shared'
import { Flex, Select, Tag, Typography } from 'antd'
import type { ModelFormValues } from '../model-settings-form'
import { modelOptionLabel, modelsOfKind } from '../model-settings-form'

interface ModelDefaultsCardProps {
  models: ModelFormValues[]
  defaults: UpdateModelSettingsRequest['defaults']
  onChange: (patch: Partial<UpdateModelSettingsRequest['defaults']>) => void
}

const EXPECTED_KIND: Record<ModelSettingCapability, ModelKind> = {
  [ModelSettingCapability.VIDEO_SCRIPT]: ModelKind.LLM,
  [ModelSettingCapability.VIDEO_ANALYSIS]: ModelKind.LLM,
  [ModelSettingCapability.PRODUCT_VIEWS]: ModelKind.IMAGE,
  [ModelSettingCapability.CLIP_GENERATION]: ModelKind.VIDEO,
  [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: ModelKind.IMAGE,
}

const RESOLUTION_OPTIONS = Object.values(Resolution).map(value => ({ value, label: value }))

export function ModelDefaultsCard({
  models,
  defaults,
  onChange,
}: ModelDefaultsCardProps): React.JSX.Element {
  return (
    <section className="model-section">
      <div className="model-section-head">
        <span className="model-section-no">02</span>
        <span className="model-section-title">环节默认模型</span>
      </div>
      <div className="model-section-body">
        <Flex vertical gap={12}>
          {MODEL_SETTING_CAPABILITIES.map(capability => {
            const options = modelsOfKind(models, EXPECTED_KIND[capability.id]).map(model => ({
              value: model.id,
              label: modelOptionLabel(model),
            }))
            const value = defaults[capability.id]
            return (
              <Flex key={capability.id} gap={12} align="center" wrap>
                <div style={{ minWidth: 220 }}>
                  <div className="model-field-label">{capability.label}</div>
                  <div className="model-hint">{capability.hint}</div>
                </div>
                <Select
                  aria-label={`${capability.label}默认模型`}
                  style={{ flex: 1, minWidth: 260 }}
                  allowClear
                  placeholder={
                    options.length ? '选择默认模型' : `还没有可用的${capability.label}模型`
                  }
                  value={value ?? undefined}
                  options={options}
                  onChange={next => onChange({ [capability.id]: next ?? null })}
                />
                {!value && <Tag color="orange">未配置</Tag>}
              </Flex>
            )
          })}
        </Flex>
        <Flex gap={12} align="center" style={{ marginTop: 16 }} wrap>
          <div style={{ minWidth: 220 }}>
            <div className="model-field-label">默认画质</div>
            <div className="model-hint">镜头生成未单独选择时使用</div>
          </div>
          <Select<VideoClipResolution>
            aria-label="默认画质"
            style={{ width: 200 }}
            value={defaults.clipResolution}
            options={RESOLUTION_OPTIONS}
            onChange={clipResolution => onChange({ clipResolution })}
          />
        </Flex>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          保存后对后续任务立即生效；未配置的环节在提交任务时会返回可读错误。
        </Typography.Text>
      </div>
    </section>
  )
}
