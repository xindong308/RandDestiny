/**
 * @file 模型设置表单面板
 * @description 持有整份模型设置的表单状态并组合模型列表与环节默认模型。保存时带上版本号，版本冲突时提示刷新；测试连接只用当前条目的表单值，不写库。任何改动都先落在内存表单，保存成功后才生效。
 */
import { ModelKind, ModelSettingCapability, type ModelSettingsView } from '@knowframe/shared'
import { Alert, App, Button, Typography } from 'antd'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { formatDateTime } from '@/lib/format'
import { ApiError, getErrorMessage } from '@/lib/request'
import {
  modelSettingsKeys,
  useSaveModelSettings,
  useTestModelConnection,
} from '../api/model-settings.api'
import {
  buildUpdateRequest,
  findFormProblem,
  keyReuseFields,
  type ModelFormValues,
  type ModelSettingsFormValues,
  toFormValues,
} from '../model-settings-form'
import { ModelCatalogCard } from './ModelCatalogCard'
import { ModelDefaultsCard } from './ModelDefaultsCard'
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

function modelLabel(values: ModelSettingsFormValues, id: string | null): string {
  if (!id) return '未配置'
  const model = values.models.find(item => item.id === id)
  return model ? `${model.label}（${model.id}）` : '已删除的模型'
}

/** 删除模型后清空指向它的默认值，不影响默认画质 */
function clearRemovedDefaults(
  defaults: ModelSettingsFormValues['defaults'],
  removed: Set<string>,
): ModelSettingsFormValues['defaults'] {
  const next = { ...defaults }
  for (const capability of Object.values(ModelSettingCapability)) {
    const id = next[capability]
    if (id && removed.has(id)) next[capability] = null
  }
  return next
}

export function ModelSettingsPanel({ view }: ModelSettingsPanelProps): React.JSX.Element {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const save = useSaveModelSettings()
  const test = useTestModelConnection()
  const [values, setValues] = useState<ModelSettingsFormValues>(() => toFormValues(view))
  const [testing, setTesting] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const problem = findFormProblem(values)

  const addModel = (model: ModelFormValues): void =>
    setValues(previous => ({ ...previous, models: [...previous.models, model] }))

  const updateModel = (model: ModelFormValues): void =>
    setValues(previous => ({
      ...previous,
      models: previous.models.map(item => (item.id === model.id ? model : item)),
    }))

  const removeModel = (id: string): void =>
    setValues(previous => ({
      ...previous,
      models: previous.models.filter(model => model.id !== id),
      defaults: clearRemovedDefaults(previous.defaults, new Set([id])),
    }))

  const handleTest = async (modelId: string): Promise<void> => {
    const model = values.models.find(item => item.id === modelId)
    if (!model) return
    const endpoint = model.endpoint.trim()
    if (!endpoint) return void message.error('请先填写请求地址')
    setTesting(modelId)
    try {
      const result = await test.mutateAsync({
        apiFormat: model.apiFormat,
        endpoint,
        endpointMode: model.endpointMode,
        ...keyReuseFields(model),
        ...(model.apiKey.trim() ? { apiKey: model.apiKey.trim() } : {}),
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
      setConflict(false)
      message.success('模型设置已保存，后续提交的任务立即生效')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // 不自动刷新：保留用户未保存的编辑，由用户确认后再加载最新配置
        setConflict(true)
        message.error('配置已被其他页面修改，请重新加载最新配置后再编辑')
      } else message.error(`保存失败：${getErrorMessage(error)}`)
    }
  }

  return (
    <div className="model-settings">
      <section className="model-hero">
        <div className="model-hero-head">
          <span className="model-hero-kicker">Model Console</span>
          <div className="model-hero-title">模型设置</div>
          <div className="model-hero-desc">
            所有模型都使用云端服务：每个模型自带 API
            格式、请求地址与独立密钥，添加模型后为各环节选择默认模型。
          </div>
        </div>
        <div className="model-hero-stats">
          <HeroStat
            label="脚本生成"
            value={modelLabel(values, values.defaults[ModelSettingCapability.VIDEO_SCRIPT])}
          />
          <HeroStat
            label="视频分析"
            value={modelLabel(values, values.defaults[ModelSettingCapability.VIDEO_ANALYSIS])}
          />
          <HeroStat
            label="角色设定图"
            value={modelLabel(values, values.defaults[ModelSettingCapability.PRODUCT_VIEWS])}
          />
          <HeroStat
            label="镜头生成"
            value={modelLabel(values, values.defaults[ModelSettingCapability.CLIP_GENERATION])}
          />
          <HeroStat
            label="分镜参考图生成"
            value={modelLabel(values, values.defaults[ModelSettingCapability.SHOT_REFERENCE_IMAGE])}
          />
          <HeroStat
            label="模型类型"
            value={`文本 ${values.models.filter(model => model.kind === ModelKind.LLM).length} · 图像 ${values.models.filter(model => model.kind === ModelKind.IMAGE).length} · 视频 ${values.models.filter(model => model.kind === ModelKind.VIDEO).length} · 多模态 ${values.models.filter(model => model.kind === ModelKind.MULTIMODAL).length}`}
          />
        </div>
      </section>

      <ModelCatalogCard
        models={values.models}
        testingId={testing}
        onAdd={addModel}
        onUpdate={updateModel}
        onRemove={removeModel}
        onTest={id => void handleTest(id)}
      />
      <ModelDefaultsCard
        models={values.models}
        defaults={values.defaults}
        onChange={patch =>
          setValues(previous => ({ ...previous, defaults: { ...previous.defaults, ...patch } }))
        }
      />

      {conflict && (
        <Alert
          type="error"
          showIcon
          title="配置已被其他页面修改"
          description="当前编辑内容仍在，重新加载会丢弃未保存的改动。"
          action={
            <Button
              size="small"
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: modelSettingsKeys.detail })
                setConflict(false)
              }}
            >
              重新加载
            </Button>
          }
        />
      )}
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
