/**
 * @file 模型设置表单面板
 * @description 持有整份模型设置的表单状态并组合概览、引擎、自定义模型 key 与镜头模型目录。顶部概览展示当前生效值；保存时带上版本号，版本冲突时提示刷新；测试连接只用当前表单值，不写库。任何改动都先落在内存表单，保存成功后才生效。
 */
import {
  CustomModelCapability,
  isHttpUrl,
  ModelConnectionTarget,
  ModelSettingCapability,
  type ModelSettingsView,
} from '@knowframe/shared'
import { Alert, App, Button, Typography } from 'antd'
import { useState } from 'react'
import { formatDateTime } from '@/lib/format'
import { ApiError, getErrorMessage } from '@/lib/request'
import { useSaveModelSettings, useTestModelConnection } from '../api/model-settings.api'
import {
  appendClipModel,
  buildUpdateRequest,
  CUSTOM_MODEL_OPTION,
  type CustomModelFormValues,
  describeApiKeyState,
  describeEngineChoice,
  engineLabel,
  engineOfOption,
  findFormProblem,
  type ModelSettingsFormValues,
  removeClipModel,
  toFormValues,
} from '../model-settings-form'
import { ClipModelCatalogCard } from './ClipModelCatalogCard'
import { CustomModelCard } from './CustomModelCard'
import { EngineSettingsCard } from './EngineSettingsCard'
import '../model-settings.css'

interface ModelSettingsPanelProps {
  view: ModelSettingsView
}

function HeroStat({ label, value }: { label: string; value: React.ReactNode }): React.JSX.Element {
  return (
    <div className="model-hero-stat">
      <div className="model-hero-stat-label">{label}</div>
      <div className="model-hero-stat-value">{value}</div>
    </div>
  )
}

export function ModelSettingsPanel({ view }: ModelSettingsPanelProps): React.JSX.Element {
  const { message } = App.useApp()
  const save = useSaveModelSettings()
  const test = useTestModelConnection()
  const [values, setValues] = useState<ModelSettingsFormValues>(() => toFormValues(view))
  const [testing, setTesting] = useState<CustomModelCapability | null>(null)
  const problem = findFormProblem(values)

  const updateCustomModel = (
    capability: CustomModelCapability,
    patch: Partial<CustomModelFormValues>,
  ): void =>
    setValues(previous => ({
      ...previous,
      customModels: {
        ...previous.customModels,
        [capability]: {
          ...(previous.customModels[capability] ?? { baseUrl: '', model: '' }),
          ...patch,
        },
      },
    }))

  const handleChoiceChange = (capability: ModelSettingCapability, option: string): void => {
    if (capability === ModelSettingCapability.PRODUCT_VIEWS) {
      setValues(previous => ({
        ...previous,
        engines: { ...previous.engines, [capability]: engineOfOption(option) },
      }))
      return
    }
    const key = capability as CustomModelCapability
    if (option === CUSTOM_MODEL_OPTION) {
      setValues(previous => ({
        ...previous,
        customModels: {
          ...previous.customModels,
          [key]: previous.customModels[key] ?? { baseUrl: '', model: '' },
        },
      }))
      return
    }
    setValues(previous => ({
      ...previous,
      customModels: { ...previous.customModels, [key]: null },
      engines: { ...previous.engines, [capability]: engineOfOption(option) },
    }))
  }

  const handleTest = async (capability: CustomModelCapability): Promise<void> => {
    const custom = values.customModels[capability]
    if (!custom) return
    if (!custom.baseUrl.trim()) return void message.error('请先填写接口地址')
    if (!isHttpUrl(custom.baseUrl.trim()))
      return void message.error('接口地址需要 http:// 或 https:// 开头，且不能带用户名密码')
    if (!custom.model.trim()) return void message.error('请先填写模型名')
    setTesting(capability)
    try {
      const result = await test.mutateAsync({
        target: ModelConnectionTarget.CUSTOM_MODEL,
        baseUrl: custom.baseUrl.trim(),
        model: custom.model.trim(),
        ...(values.apiKey.trim() ? { apiKey: values.apiKey.trim() } : {}),
      })
      const detail = `${result.message || '已完成探测'}，耗时 ${result.latencyMs} ms`
      if (result.ok) message.success(`连接成功：${detail}`)
      else message.error(`连接失败：${detail}`)
    } catch (error) {
      message.error(`测试连接失败：${getErrorMessage(error)}`)
    } finally {
      setTesting(null)
    }
  }

  const handleSave = async (): Promise<void> => {
    if (problem) return void message.error(problem)
    try {
      await save.mutateAsync(buildUpdateRequest(values))
      message.success('模型设置已保存，后续提交的任务立即生效')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409)
        message.error('配置已被其他页面修改，请刷新后重试')
      else message.error(`保存失败：${getErrorMessage(error)}`)
    }
  }

  return (
    <div className="model-settings">
      <section className="model-hero">
        <div className="model-hero-head">
          <span className="model-hero-kicker">Model Console</span>
          <div className="model-hero-title">模型设置</div>
          <div className="model-hero-desc">
            为脚本生成、视频分析与角色设定图选择引擎，脚本与分析还可就地下拉接入自定义大模型；保存后对后续任务立即生效。
          </div>
        </div>
        <div className="model-hero-stats">
          <HeroStat label="全局默认引擎" value={engineLabel(values.defaultEngine)} />
          <HeroStat
            label="脚本生成"
            value={describeEngineChoice(
              values.engines,
              values.customModels,
              ModelSettingCapability.VIDEO_SCRIPT,
              values.defaultEngine,
            )}
          />
          <HeroStat
            label="视频分析"
            value={describeEngineChoice(
              values.engines,
              values.customModels,
              ModelSettingCapability.VIDEO_ANALYSIS,
              values.defaultEngine,
            )}
          />
          <HeroStat
            label="角色设定图"
            value={describeEngineChoice(
              values.engines,
              values.customModels,
              ModelSettingCapability.PRODUCT_VIEWS,
              values.defaultEngine,
            )}
          />
        </div>
      </section>

      <EngineSettingsCard
        defaultEngine={values.defaultEngine}
        engines={values.engines}
        customModels={values.customModels}
        sources={view.sources}
        testing={testing}
        onDefaultEngineChange={engine =>
          setValues(previous => ({ ...previous, defaultEngine: engine }))
        }
        onChoiceChange={handleChoiceChange}
        onCustomModelChange={updateCustomModel}
        onTest={capability => void handleTest(capability)}
      />
      <CustomModelCard
        apiKey={values.apiKey}
        clearApiKey={values.clearApiKey}
        hasApiKey={view.hasApiKey}
        savedKeyState={describeApiKeyState(view)}
        onChangeKey={apiKey => setValues(previous => ({ ...previous, apiKey }))}
        onChangeClear={clearApiKey => setValues(previous => ({ ...previous, clearApiKey }))}
      />
      <ClipModelCatalogCard
        rows={values.clipModels}
        source={view.sources.clipModels}
        onAdd={entry => setValues(previous => appendClipModel(previous, entry))}
        onRemove={id => setValues(previous => removeClipModel(previous, id))}
      />

      {problem && <Alert type="warning" showIcon title={problem} />}

      <div className="model-save-bar">
        <Button
          type="primary"
          loading={save.isPending}
          disabled={Boolean(problem)}
          onClick={() => void handleSave()}
        >
          保存设置
        </Button>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {`保存后立即对后续提交的任务生效，进行中的任务沿用提交时的配置。上次保存：${formatDateTime(view.updatedAt)}`}
        </Typography.Text>
      </div>
    </div>
  )
}
