/**
 * @file 自定义模型弹窗
 * @description 新增或编辑一个模型条目：模型类型、API 格式、请求地址与完整 URL 开关、独立 API key、厂商模型 ID（可拉取列表或手填）、展示名，以及高级配置中的模型标识与图像/视频能力。编辑时模型标识只读、密钥留空表示沿用；只编辑当前表单，不直接请求保存接口。
 */
import {
  isHttpUrl,
  MODEL_API_KEY_MAX,
  MODEL_ENDPOINT_MAX,
  MODEL_LABEL_MAX,
  MODEL_NAME_MAX,
  ModelEndpointMode,
  ModelKind,
  VideoClipModelIdSchema,
  VideoClipResolution as Resolution,
} from '@knowframe/shared'
import {
  App,
  AutoComplete,
  Button,
  Checkbox,
  Collapse,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Switch,
  Typography,
} from 'antd'
import { useState } from 'react'
import { getErrorMessage } from '@/lib/request'
import { useAvailableModels } from '../api/model-settings.api'
import {
  apiFormatInfo,
  apiFormatLabel,
  apiFormatsOfKind,
  hasImageCapabilities,
  keyReuseFields,
  modelKindLabel,
  newModel,
  normalizeModelId,
  type ModelFormValues,
} from '../model-settings-form'

interface AddModelModalProps {
  open: boolean
  existingIds: readonly string[]
  /** 编辑已有条目时传入初始值与模式；新增时留空 */
  initial?: ModelFormValues
  mode?: 'create' | 'edit'
  onSubmit: (model: ModelFormValues) => void
  onClose: () => void
}

const KIND_OPTIONS = Object.values(ModelKind).map(kind => ({
  value: kind,
  label: modelKindLabel(kind),
}))

const RESOLUTIONS = Object.values(Resolution).map(value => ({ value, label: value }))

const ENDPOINT_MODE_OPTIONS = Object.values(ModelEndpointMode).map(mode => ({
  value: mode,
  label: mode === ModelEndpointMode.FULL ? '完整 URL（按原样请求）' : '基址（按格式拼接路径）',
}))

export function AddModelModal(props: AddModelModalProps): React.JSX.Element | null {
  // 关闭时整块卸载，打开时按初始值重新挂载，避免残留上一次的输入
  return props.open ? <ModelFormModal {...props} /> : null
}

function ModelFormModal({
  existingIds,
  initial,
  mode = 'create',
  onSubmit,
  onClose,
}: AddModelModalProps): React.JSX.Element {
  const [form] = Form.useForm<ModelFormValues>()
  const { message } = App.useApp()
  const [draft, setDraft] = useState<ModelFormValues>(() => initial ?? newModel(ModelKind.LLM))
  const [modelOptions, setModelOptions] = useState<{ value: string }[]>([])
  const available = useAvailableModels()
  const editing = mode === 'edit'
  const formats = apiFormatsOfKind(draft.kind)

  const reset = (): void => {
    const next = initial ?? newModel(ModelKind.LLM)
    setDraft(next)
    setModelOptions([])
    form.setFieldsValue(next)
  }

  const patchDraft = (patch: Partial<ModelFormValues>): void => {
    setDraft(previous => ({ ...previous, ...patch }))
    form.setFieldsValue(patch)
  }

  const changeKind = (kind: ModelKind): void => {
    const next = newModel(kind)
    setModelOptions([])
    setDraft(next)
    form.setFieldsValue(next)
  }

  const changeFormat = (apiFormat: ModelFormValues['apiFormat']): void => {
    const previousDefault = apiFormatInfo(draft.apiFormat)?.defaultEndpoint
    const endpoint =
      draft.endpoint.trim() && draft.endpoint.trim() !== previousDefault
        ? draft.endpoint
        : (apiFormatInfo(apiFormat)?.defaultEndpoint ?? draft.endpoint)
    patchDraft({ apiFormat, endpoint })
  }

  const changeModel = (value: string): void => {
    const autoId = normalizeModelId(draft.model)
    const nextId = !draft.id.trim() || draft.id === autoId ? normalizeModelId(value) : draft.id
    patchDraft({ model: value, id: nextId })
  }

  const fetchModels = async (): Promise<void> => {
    const endpoint = draft.endpoint.trim()
    if (!endpoint || !isHttpUrl(endpoint))
      return void message.warning('请先填写合法的请求地址，再拉取模型列表')
    try {
      const result = await available.mutateAsync({
        apiFormat: draft.apiFormat,
        endpoint,
        endpointMode: draft.endpointMode,
        // 编辑时留空密钥表示沿用已保存的密钥，必须带上模型标识后端才能复用
        ...keyReuseFields(draft),
        ...(draft.apiKey.trim() ? { apiKey: draft.apiKey.trim() } : {}),
      })
      setModelOptions(result.models.map(model => ({ value: model })))
      if (result.models.length === 0) message.warning(result.message || '厂商没有返回任何模型')
      else message.success(result.message || `已获取 ${result.models.length} 个模型`)
    } catch (error) {
      setModelOptions([])
      message.error(`拉取模型列表失败：${getErrorMessage(error)}`)
    }
  }

  const submit = (values: ModelFormValues): void => {
    onSubmit({
      ...draft,
      ...values,
      id: values.id.trim(),
      label: values.label.trim(),
      model: values.model.trim(),
      endpoint: values.endpoint.trim(),
      editModel: values.editModel?.trim() ?? '',
    })
    reset()
  }

  return (
    <Modal
      open
      title={editing ? '编辑模型' : '自定义模型'}
      okText={editing ? '保存模型' : '添加模型'}
      cancelText="取消"
      width={680}
      destroyOnHidden
      onOk={() => form.submit()}
      onCancel={() => {
        reset()
        onClose()
      }}
      footer={[
        <Button key="reset" onClick={reset}>
          重置
        </Button>,
        <Button key="submit" type="primary" onClick={() => form.submit()}>
          {editing ? '保存模型' : '添加模型'}
        </Button>,
      ]}
    >
      <Form<ModelFormValues>
        form={form}
        layout="vertical"
        initialValues={draft}
        onFinish={submit}
        onValuesChange={(_, all) => setDraft(all)}
      >
        <Form.Item
          name="kind"
          label="模型类型"
          rules={[{ required: true, message: '请选择模型类型' }]}
        >
          <Select options={KIND_OPTIONS} disabled={editing} onChange={changeKind} />
        </Form.Item>
        <Form.Item
          name="apiFormat"
          label="API 格式"
          rules={[{ required: true, message: '请选择 API 格式' }]}
          extra={apiFormatInfo(draft.apiFormat)?.hint}
        >
          <Select
            options={formats.map(format => ({ value: format.id, label: format.label }))}
            onChange={changeFormat}
          />
        </Form.Item>
        <Form.Item
          name="endpointMode"
          label="请求地址模式"
          rules={[{ required: true }]}
          extra="完整 URL 直接按该地址请求；基址会按 API 格式拼接标准路径。"
        >
          <Select options={ENDPOINT_MODE_OPTIONS} />
        </Form.Item>
        <Form.Item
          name="endpoint"
          label="请求地址"
          rules={[
            { required: true, message: '请填写请求地址' },
            {
              validator: async (_, value: string) => {
                if (value && !isHttpUrl(value.trim()))
                  throw new Error('需要 http:// 或 https:// 开头的地址')
              },
            },
          ]}
        >
          <Input
            maxLength={MODEL_ENDPOINT_MAX}
            placeholder="https://api.example.com/v1/chat/completions"
          />
        </Form.Item>
        <Form.Item
          name="apiKey"
          label="API 密钥"
          rules={[
            {
              required: !editing || !draft.hasSavedKey,
              message: '请填写该模型的 API key',
            },
          ]}
          extra={
            editing && draft.hasSavedKey
              ? '留空表示沿用已保存的密钥。'
              : '每个模型各自保存密钥，读取接口只返回末四位。'
          }
        >
          <Input.Password
            maxLength={MODEL_API_KEY_MAX}
            placeholder="填写该模型所属账号的 API key"
          />
        </Form.Item>
        <Form.Item label="模型 ID" required extra="可拉取厂商模型列表，也可以直接手动填写。">
          <div style={{ display: 'flex', gap: 8 }}>
            <Form.Item name="model" noStyle rules={[{ required: true, message: '请填写模型 ID' }]}>
              <AutoComplete
                style={{ flex: 1 }}
                options={modelOptions}
                onChange={changeModel}
                placeholder="例如 gpt-4o-mini、wan2.6-image"
              />
            </Form.Item>
            <Button loading={available.isPending} onClick={() => void fetchModels()}>
              拉取列表
            </Button>
          </div>
        </Form.Item>
        <Form.Item
          name="label"
          label="模型展示名称"
          rules={[{ required: true, message: '请填写展示名称' }]}
          extra="未填写时请使用便于识别的名称，例如「万相参考生视频」。"
        >
          <Input maxLength={MODEL_LABEL_MAX} placeholder="万相参考生视频" />
        </Form.Item>

        <Collapse
          ghost
          items={[
            {
              key: 'advanced',
              label: '高级配置',
              children: (
                <>
                  <Form.Item
                    name="id"
                    label="模型标识"
                    extra="小写字母、数字与连字符；任务记录会保存该标识，默认由模型 ID 生成。"
                    rules={[
                      { required: true, message: '请填写模型标识' },
                      {
                        validator: async (_, value: string) => {
                          if (!value?.trim()) return
                          const parsed = VideoClipModelIdSchema.safeParse(value.trim())
                          if (!parsed.success)
                            throw new Error(parsed.error.issues[0]?.message ?? '模型标识格式不正确')
                          if (existingIds.includes(value.trim())) throw new Error('模型标识已存在')
                        },
                      },
                    ]}
                  >
                    <Input placeholder="wan-r2v" disabled={editing} />
                  </Form.Item>

                  {hasImageCapabilities(draft.kind) && (
                    <>
                      <Form.Item
                        name="supportsReferenceImages"
                        label="支持参考图"
                        valuePropName="checked"
                      >
                        <Switch />
                      </Form.Item>
                      <Form.Item
                        name="supportsEdit"
                        label="支持基于上一版编辑"
                        valuePropName="checked"
                      >
                        <Switch />
                      </Form.Item>
                      <Form.Item name="editModel" label="编辑使用的模型 ID（可选）">
                        <Input maxLength={MODEL_NAME_MAX} placeholder="留空沿用上面的模型 ID" />
                      </Form.Item>
                    </>
                  )}

                  {draft.kind === ModelKind.VIDEO && (
                    <>
                      <Form.Item name="resolutions" label="支持的画质" rules={[{ required: true }]}>
                        <Checkbox.Group options={RESOLUTIONS} />
                      </Form.Item>
                      <Form.Item
                        name="maxDurationSec"
                        label="单次最大时长（秒）"
                        rules={[{ required: true }]}
                      >
                        <InputNumber min={2} max={45} style={{ width: '100%' }} />
                      </Form.Item>
                      <Form.Item
                        name="maxReferenceImages"
                        label="最大参考图数量"
                        rules={[{ required: true }]}
                      >
                        <InputNumber min={0} max={50} style={{ width: '100%' }} />
                      </Form.Item>
                      <Form.Item
                        name="supportsFirstFrame"
                        label="支持首帧引导"
                        valuePropName="checked"
                      >
                        <Switch />
                      </Form.Item>
                      <Form.Item name="supportsAudio" label="支持原生声音" valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </>
                  )}
                </>
              ),
            },
          ]}
        />

        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {`${modelKindLabel(draft.kind)}的能力由你声明；连通性测试会发起一次真实请求，会消耗少量模型 Token。`}
          {` 当前格式：${apiFormatLabel(draft.apiFormat)}。`}
        </Typography.Text>
      </Form>
    </Modal>
  )
}
