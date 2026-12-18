/**
 * @file 模型设置表单转换与校验
 * @description 负责「接口视图 ↔ 页面表单值」的转换：每个模型条目自带 API 格式、请求地址、地址模式与独立密钥；保存前校验模型标识唯一与格式、格式与类型匹配、地址、缺密钥、默认模型类型与默认画质。页面组件只负责渲染。
 */
import {
  isApiFormatAllowedForKind,
  isHttpUrl,
  MODEL_API_FORMATS,
  ModelApiFormat,
  type ModelApiFormatInfo,
  ModelEndpointMode,
  MODEL_KIND_LABELS,
  ModelKind,
  type ModelCatalogEntryView,
  ModelSettingCapability,
  MODEL_SETTING_CAPABILITIES,
  type ModelSettingsView,
  modelApiFormatsOfKind,
  type UpdateModelSettingsRequest,
  type VideoClipResolution,
  VideoClipModelIdSchema,
} from '@knowframe/shared'

/** 表单中的模型条目；apiKey 留空表示沿用已保存值 */
export interface ModelFormValues {
  id: string
  label: string
  kind: ModelKind
  model: string
  apiFormat: ModelApiFormat
  endpoint: string
  endpointMode: ModelEndpointMode
  apiKey: string
  /** 已保存过密钥（来自读取接口，仅用于展示与清空选项） */
  hasSavedKey: boolean
  clearApiKey: boolean
  supportsReferenceImages: boolean
  supportsEdit: boolean
  editModel: string
  resolutions: VideoClipResolution[]
  maxDurationSec: number
  maxReferenceImages: number
  supportsFirstFrame: boolean
  supportsAudio: boolean
}

export interface ModelSettingsFormValues {
  version: number
  models: ModelFormValues[]
  defaults: UpdateModelSettingsRequest['defaults']
}

export function modelKindLabel(kind: ModelKind): string {
  return MODEL_KIND_LABELS[kind]
}

export function apiFormatInfo(apiFormat: ModelApiFormat): ModelApiFormatInfo | undefined {
  return MODEL_API_FORMATS.find(item => item.id === apiFormat)
}

export function apiFormatLabel(apiFormat: ModelApiFormat): string {
  return apiFormatInfo(apiFormat)?.label ?? apiFormat
}

/** 某个模型类型可选的 API 格式；多模态模型沿用图像生成格式 */
export function apiFormatsOfKind(kind: ModelKind): readonly ModelApiFormatInfo[] {
  return modelApiFormatsOfKind(kind)
}

export function modelsOfKind(models: ModelFormValues[], kind: ModelKind): ModelFormValues[] {
  return models.filter(model => model.kind === kind)
}

/** 图像模型与多模态模型都使用图像生成格式，支持参考图与编辑能力 */
export function hasImageCapabilities(kind: ModelKind): boolean {
  return kind === ModelKind.IMAGE || kind === ModelKind.MULTIMODAL
}

/** 模型选择项文案：展示名（模型标识） */
export function modelOptionLabel(model: ModelFormValues): string {
  return `${model.label}（${model.id}）`
}

/** 由厂商模型 ID 归一化出本机唯一标识：小写，非字母数字转连字符，去掉首尾连字符 */
export function normalizeModelId(model: string): string {
  return model
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function toFormValues(view: ModelSettingsView): ModelSettingsFormValues {
  return {
    version: view.version,
    models: view.models.map(toFormValuesOf),
    defaults: { ...view.defaults },
  }
}

function toFormValuesOf(model: ModelCatalogEntryView): ModelFormValues {
  const base = {
    id: model.id,
    label: model.label,
    kind: model.kind,
    model: model.model,
    apiFormat: model.apiFormat,
    endpoint: model.endpoint,
    endpointMode: model.endpointMode,
    apiKey: '',
    hasSavedKey: model.hasApiKey,
    clearApiKey: false,
  }
  if (model.kind === ModelKind.IMAGE || model.kind === ModelKind.MULTIMODAL)
    return {
      ...base,
      supportsReferenceImages: model.supportsReferenceImages,
      supportsEdit: model.supportsEdit,
      editModel: model.editModel ?? '',
      resolutions: [],
      maxDurationSec: 15,
      maxReferenceImages: 5,
      supportsFirstFrame: false,
      supportsAudio: false,
    }
  if (model.kind === ModelKind.VIDEO)
    return {
      ...base,
      supportsReferenceImages: false,
      supportsEdit: false,
      editModel: '',
      resolutions: [...model.resolutions],
      maxDurationSec: model.maxDurationSec,
      maxReferenceImages: model.maxReferenceImages,
      supportsFirstFrame: model.supportsFirstFrame,
      supportsAudio: model.supportsAudio,
    }
  return {
    ...base,
    supportsReferenceImages: false,
    supportsEdit: false,
    editModel: '',
    resolutions: [],
    maxDurationSec: 15,
    maxReferenceImages: 5,
    supportsFirstFrame: false,
    supportsAudio: false,
  }
}

/** 新增一条空模型：按格式预填请求地址与能力默认值 */
export function newModel(kind: ModelKind, apiFormat?: ModelApiFormat): ModelFormValues {
  const format =
    apiFormatsOfKind(kind).find(item => item.id === apiFormat) ?? apiFormatsOfKind(kind)[0]
  return {
    id: '',
    label: '',
    kind,
    model: '',
    apiFormat: format?.id ?? ModelApiFormat.OPENAI_CHAT,
    endpoint: format?.defaultEndpoint ?? '',
    endpointMode: ModelEndpointMode.FULL,
    apiKey: '',
    hasSavedKey: false,
    clearApiKey: false,
    supportsReferenceImages: kind === ModelKind.IMAGE || kind === ModelKind.MULTIMODAL,
    supportsEdit: kind === ModelKind.IMAGE || kind === ModelKind.MULTIMODAL,
    editModel: '',
    resolutions: kind === ModelKind.VIDEO ? ['720P'] : [],
    maxDurationSec: 15,
    maxReferenceImages: 5,
    supportsFirstFrame: kind === ModelKind.VIDEO,
    supportsAudio: false,
  }
}

function toRequestModel(model: ModelFormValues): UpdateModelSettingsRequest['models'][number] {
  const common = {
    id: model.id.trim(),
    label: model.label.trim(),
    model: model.model.trim(),
    apiFormat: model.apiFormat,
    endpoint: model.endpoint.trim(),
    endpointMode: model.endpointMode,
  }
  const keyFields = {
    ...(model.clearApiKey ? { clearApiKey: true } : {}),
    ...(!model.clearApiKey && model.apiKey.trim() ? { apiKey: model.apiKey.trim() } : {}),
  }
  if (model.kind === ModelKind.IMAGE)
    return {
      ...common,
      kind: ModelKind.IMAGE,
      supportsReferenceImages: model.supportsReferenceImages,
      supportsEdit: model.supportsEdit,
      editModel: model.editModel.trim() || null,
      ...keyFields,
    }
  if (model.kind === ModelKind.MULTIMODAL)
    return {
      ...common,
      kind: ModelKind.MULTIMODAL,
      apiFormat: ModelApiFormat.DASHSCOPE_IMAGE,
      supportsReferenceImages: model.supportsReferenceImages,
      supportsEdit: model.supportsEdit,
      editModel: model.editModel.trim() || null,
      ...keyFields,
    }
  if (model.kind === ModelKind.VIDEO)
    return {
      ...common,
      kind: ModelKind.VIDEO,
      resolutions: model.resolutions,
      maxDurationSec: model.maxDurationSec,
      maxReferenceImages: model.maxReferenceImages,
      supportsFirstFrame: model.supportsFirstFrame,
      supportsAudio: model.supportsAudio,
      ...keyFields,
    }
  return { ...common, kind: model.kind, ...keyFields }
}

export function buildUpdateRequest(values: ModelSettingsFormValues): UpdateModelSettingsRequest {
  return {
    version: values.version,
    models: values.models.map(toRequestModel),
    defaults: values.defaults,
  }
}

/** 条目当前是否已有可用密钥：勾选清空时只看新填的值 */
export function hasUsableKey(model: ModelFormValues): boolean {
  if (model.clearApiKey) return Boolean(model.apiKey.trim())
  return Boolean(model.apiKey.trim()) || model.hasSavedKey
}

/**
 * 拉取模型列表与测试连接的公共参数：编辑已有条目且密钥留空时带上模型标识，
 * 让后端复用已保存的密钥；改填新值或勾选清空时都不带。
 */
export function keyReuseFields(model: ModelFormValues): { modelId?: string } {
  return model.hasSavedKey && !model.apiKey.trim() && !model.clearApiKey
    ? { modelId: model.id }
    : {}
}

const EXPECTED_KIND: Record<ModelSettingCapability, ModelKind> = {
  [ModelSettingCapability.VIDEO_SCRIPT]: ModelKind.LLM,
  [ModelSettingCapability.VIDEO_ANALYSIS]: ModelKind.LLM,
  [ModelSettingCapability.PRODUCT_VIEWS]: ModelKind.IMAGE,
  [ModelSettingCapability.CLIP_GENERATION]: ModelKind.VIDEO,
  [ModelSettingCapability.SHOT_REFERENCE_IMAGE]: ModelKind.IMAGE,
}

/** 保存前的可读提示；返回 null 表示可以提交 */
export function findFormProblem(values: ModelSettingsFormValues): string | null {
  const modelIds = new Set<string>()
  for (const model of values.models) {
    const id = model.id.trim()
    const name = model.label.trim() || model.model.trim() || '未命名模型'
    if (!id) return '请填写模型标识'
    const idCheck = VideoClipModelIdSchema.safeParse(id)
    if (!idCheck.success) return idCheck.error.issues[0]?.message ?? '模型标识格式不正确'
    if (modelIds.has(id)) return `模型标识「${id}」重复`
    modelIds.add(id)
    const format = apiFormatInfo(model.apiFormat)
    if (!format) return `模型「${name}」的 API 格式无效`
    if (!isApiFormatAllowedForKind(model.apiFormat, model.kind))
      return `「${format.label}」不能用于${modelKindLabel(model.kind)}`
    if (!model.endpoint.trim()) return `请填写模型「${name}」的请求地址`
    if (!isHttpUrl(model.endpoint.trim()))
      return '请求地址需要 http:// 或 https:// 开头，且不能带用户名密码'
    if (!model.model.trim()) return `请填写模型「${name}」的模型 ID`
    if (!model.label.trim()) return `请填写模型「${id}」的展示名`
    if (!hasUsableKey(model)) return `请为模型「${name}」填写 API key`
    if (model.kind === ModelKind.VIDEO && model.resolutions.length === 0)
      return `请为视频模型「${name}」至少选择一个画质`
  }

  const byId = new Map(values.models.map(model => [model.id.trim(), model]))
  for (const capability of MODEL_SETTING_CAPABILITIES) {
    const id = values.defaults[capability.id]
    if (!id) continue
    const model = byId.get(id)
    if (!model) return `${capability.label}的默认模型不在模型目录中`
    if (model.kind !== EXPECTED_KIND[capability.id])
      return `${capability.label}需要 ${modelKindLabel(EXPECTED_KIND[capability.id])}`
  }
  const clipId = values.defaults[ModelSettingCapability.CLIP_GENERATION]
  const clip = clipId ? byId.get(clipId) : undefined
  if (clip?.kind === ModelKind.VIDEO && !clip.resolutions.includes(values.defaults.clipResolution))
    return '默认画质必须被默认视频模型支持'
  return null
}
