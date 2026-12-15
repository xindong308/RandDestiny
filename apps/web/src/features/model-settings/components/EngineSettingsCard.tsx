/**
 * @file 引擎选择分区
 * @description 选择全局默认引擎与三个环节（脚本生成、视频分析、角色设定图）的引擎；脚本与分析还可选「自定义模型」并就地配置地址与模型名、逐项测试连接。改动通过回调交给页面统一提交。
 */
import {
  AGENT_ENGINE_OPTIONS,
  type AgentEngineId,
  CUSTOM_MODEL_BASE_URL_MAX,
  CUSTOM_MODEL_NAME_MAX,
  CustomModelCapability,
  MODEL_SETTING_CAPABILITIES,
  ModelSettingCapability,
  type ModelSettingSourceMap,
} from '@knowframe/shared'
import { Button, Input, Select, Typography } from 'antd'
import type { CustomModelFormValues } from '../model-settings-form'
import {
  CUSTOM_MODEL_OPTION,
  describeEngineChoice,
  engineChoiceOptionOf,
  ENGINE_SELECT_OPTIONS,
  engineLabel,
} from '../model-settings-form'
import { SourceTag } from './SourceTag'

interface EngineSettingsCardProps {
  defaultEngine: AgentEngineId
  engines: Record<ModelSettingCapability, AgentEngineId | null>
  customModels: Record<CustomModelCapability, CustomModelFormValues | null>
  sources: ModelSettingSourceMap
  testing: CustomModelCapability | null
  onDefaultEngineChange: (engine: AgentEngineId) => void
  onChoiceChange: (capability: ModelSettingCapability, option: string) => void
  onCustomModelChange: (
    capability: CustomModelCapability,
    patch: Partial<CustomModelFormValues>,
  ) => void
  onTest: (capability: CustomModelCapability) => void
}

function engineHint(engine: AgentEngineId): string | undefined {
  return AGENT_ENGINE_OPTIONS.find(option => option.id === engine)?.hint
}

export function EngineSettingsCard({
  defaultEngine,
  engines,
  customModels,
  sources,
  testing,
  onDefaultEngineChange,
  onChoiceChange,
  onCustomModelChange,
  onTest,
}: EngineSettingsCardProps): React.JSX.Element {
  return (
    <section className="model-section">
      <div className="model-section-head">
        <span className="model-section-no">01</span>
        <span className="model-section-title">各环节 AI 引擎</span>
        <span className="model-section-side">
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            引擎只影响本机 Agent 执行
          </Typography.Text>
        </span>
      </div>
      <div className="model-section-body">
        <div className="model-default-row">
          <div style={{ minWidth: 0 }}>
            <span className="model-field-label">全局默认引擎</span>
            <span className="model-hint">未单独选择的环节跟随此引擎。</span>
          </div>
          <div style={{ minWidth: 220, flex: 1 }}>
            <Select<AgentEngineId>
              aria-label="全局默认引擎"
              className="model-select"
              value={defaultEngine}
              options={AGENT_ENGINE_OPTIONS.map(option => ({
                value: option.id,
                label: option.label,
              }))}
              onChange={onDefaultEngineChange}
            />
            <span className="model-hint">{engineHint(defaultEngine)}</span>
          </div>
          <SourceTag source={sources.defaultEngine} />
        </div>

        <div className="model-engine-grid">
          {MODEL_SETTING_CAPABILITIES.map(capability => {
            const isProductView = capability.id === ModelSettingCapability.PRODUCT_VIEWS
            const custom = isProductView
              ? null
              : customModels[capability.id as CustomModelCapability]
            const options = isProductView
              ? ENGINE_SELECT_OPTIONS.filter(option => option.value !== CUSTOM_MODEL_OPTION)
              : ENGINE_SELECT_OPTIONS
            return (
              <div key={capability.id} className="model-engine-tile">
                <div className="model-tile-head">
                  <span className="model-tile-label">{capability.label}</span>
                  <SourceTag source={sources[capability.id]} />
                </div>
                <Select<string>
                  aria-label={`${capability.label}引擎`}
                  className="model-select"
                  value={engineChoiceOptionOf(engines, customModels, capability.id)}
                  options={[...options]}
                  onChange={option => onChoiceChange(capability.id, option)}
                />
                <div className="model-hint model-current">
                  当前生效：
                  {describeEngineChoice(engines, customModels, capability.id, defaultEngine)}
                </div>
                {custom && (
                  <div className="model-custom-inline">
                    <Input
                      aria-label={`${capability.label}自定义模型地址`}
                      placeholder="https://api.openai.com/v1"
                      maxLength={CUSTOM_MODEL_BASE_URL_MAX}
                      value={custom.baseUrl}
                      onChange={event =>
                        onCustomModelChange(capability.id as CustomModelCapability, {
                          baseUrl: event.target.value,
                        })
                      }
                    />
                    <Input
                      aria-label={`${capability.label}自定义模型名`}
                      placeholder="gpt-4o-mini"
                      maxLength={CUSTOM_MODEL_NAME_MAX}
                      value={custom.model}
                      onChange={event =>
                        onCustomModelChange(capability.id as CustomModelCapability, {
                          model: event.target.value,
                        })
                      }
                    />
                    <Button
                      size="small"
                      loading={testing === capability.id}
                      onClick={() => onTest(capability.id as CustomModelCapability)}
                    >
                      测试连接
                    </Button>
                  </div>
                )}
                {!custom && <div className="model-hint">{capability.hint}</div>}
              </div>
            )
          })}
        </div>

        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {`全局默认：${engineLabel(defaultEngine)}。脚本与分析可在下拉框里切换到自定义大模型；未单独选择的环节跟随全局默认，角色设定图始终使用本地生图引擎。`}
        </Typography.Text>
      </div>
    </section>
  )
}
