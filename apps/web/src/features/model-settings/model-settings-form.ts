/**
 * @file 模型设置表单转换与校验
 * @description 负责「接口视图 ↔ 页面表单值」的转换：脚本与分析各自可独立选择本地引擎或自定义大模型；填入密钥时提交新密钥、留空沿用已保存值、勾选清空提交清空标记；镜头模型目录的增删落成完整请求体。同时提供来源文案、引擎选择说明与目录条目的纯函数校验，页面组件只负责渲染。
 */
import {
  AGENT_ENGINE_OPTIONS,
  type AgentEngineId,
  CustomModelCapability,
  DEFAULT_MODEL_SETTINGS,
  isHttpUrl,
  ModelSettingCapability,
  ModelSettingSource,
  type ModelSettingsView,
  type UpdateModelSettingsRequest,
  type VideoClipModelEntryInput,
  VideoClipModelEntrySchema,
  type VideoClipResolution,
} from '@knowframe/shared'

/** 内置镜头模型标识：默认目录中的条目是内置的，不能删除 */
export const BUILTIN_CLIP_MODEL_IDS: readonly string[] = DEFAULT_MODEL_SETTINGS.clipModels.map(
  model => model.id,
)

/** 目录编辑行；与接口条目的区别是允许空展示名与空画质，便于逐项提示用户补全 */
export interface ClipModelFormRow {
  id: string
  label: string
  resolutions: VideoClipResolution[]
}

/** 某个环节的自定义大模型配置；地址与模型名在保存时才会落库 */
export interface CustomModelFormValues {
  baseUrl: string
  model: string
}

export interface ModelSettingsFormValues {
  /** 乐观锁版本号，保存时原样提交 */
  version: number
  defaultEngine: AgentEngineId
  engines: Record<ModelSettingCapability, AgentEngineId | null>
  /** 脚本与分析各自是否走自定义模型；null 表示该环节使用本地引擎 */
  customModels: Record<CustomModelCapability, CustomModelFormValues | null>
  /** 新密钥；留空表示沿用已保存的密钥（所有自定义模型共用一把） */
  apiKey: string
  /** 勾选后清空已保存的密钥 */
  clearApiKey: boolean
  clipModels: ClipModelFormRow[]
}

/** 下拉里代表「跟随全局默认」的哨兵值；null 在 Select 中会被当成未选择，无法显示对应文案 */
export const FOLLOW_DEFAULT_OPTION = ''
/** 引擎下拉里的「自定义模型」选项，选中后就地配置地址与模型名 */
export const CUSTOM_MODEL_OPTION = 'custom'

/** 引擎下拉：第一项跟随全局默认，最后一项是自定义模型 */
export const ENGINE_SELECT_OPTIONS: readonly { value: string; label: string }[] = [
  { value: FOLLOW_DEFAULT_OPTION, label: '跟随全局默认' },
  ...AGENT_ENGINE_OPTIONS.map(option => ({ value: option.id, label: option.label })),
  { value: CUSTOM_MODEL_OPTION, label: '自定义模型（OpenAI 兼容）' },
]

const CUSTOM_CAPABILITIES: readonly CustomModelCapability[] = [
  CustomModelCapability.VIDEO_SCRIPT,
  CustomModelCapability.VIDEO_ANALYSIS,
]

export function engineOptionOf(engine: AgentEngineId | null): string {
  return engine ?? FOLLOW_DEFAULT_OPTION
}

export function engineOfOption(option: string): AgentEngineId | null {
  return AGENT_ENGINE_OPTIONS.find(engine => engine.id === option)?.id ?? null
}

export function engineLabel(engine: AgentEngineId): string {
  return AGENT_ENGINE_OPTIONS.find(option => option.id === engine)?.label ?? engine
}

/** 某个环节当前在下拉框中应选中的值：自定义模型优先于本地引擎 */
export function engineChoiceOptionOf(
  engines: Record<ModelSettingCapability, AgentEngineId | null>,
  customModels: Record<CustomModelCapability, CustomModelFormValues | null>,
  capability: ModelSettingCapability,
): string {
  const custom = customModels[capability as CustomModelCapability]
  if (capability !== ModelSettingCapability.PRODUCT_VIEWS && custom) return CUSTOM_MODEL_OPTION
  return engineOptionOf(engines[capability])
}

function toFormCustom(
  value: ModelSettingsView['customModels'][CustomModelCapability],
): CustomModelFormValues | null {
  return value ? { baseUrl: value.baseUrl, model: value.model } : null
}

export function toFormValues(view: ModelSettingsView): ModelSettingsFormValues {
  return {
    version: view.version,
    defaultEngine: view.defaultEngine,
    engines: { ...view.engines },
    customModels: {
      [CustomModelCapability.VIDEO_SCRIPT]: toFormCustom(
        view.customModels[CustomModelCapability.VIDEO_SCRIPT],
      ),
      [CustomModelCapability.VIDEO_ANALYSIS]: toFormCustom(
        view.customModels[CustomModelCapability.VIDEO_ANALYSIS],
      ),
    },
    apiKey: '',
    clearApiKey: false,
    clipModels: view.clipModels.map(row => ({
      id: row.id,
      label: row.label,
      resolutions: [...row.resolutions],
    })),
  }
}

function toCustomConfig(
  value: CustomModelFormValues | null,
): UpdateModelSettingsRequest['customModels'][CustomModelCapability] {
  if (!value) return null
  const baseUrl = value.baseUrl.trim()
  const model = value.model.trim()
  // 非法项由 findFormProblem 拦截，这里落成 null 避免提交半成品
  if (!baseUrl || !model) return null
  return { baseUrl, model }
}

export function buildUpdateRequest(values: ModelSettingsFormValues): UpdateModelSettingsRequest {
  const request: UpdateModelSettingsRequest = {
    version: values.version,
    defaultEngine: values.defaultEngine,
    engines: { ...values.engines },
    customModels: {
      [CustomModelCapability.VIDEO_SCRIPT]: toCustomConfig(
        values.customModels[CustomModelCapability.VIDEO_SCRIPT],
      ),
      [CustomModelCapability.VIDEO_ANALYSIS]: toCustomConfig(
        values.customModels[CustomModelCapability.VIDEO_ANALYSIS],
      ),
    },
    clipModels: values.clipModels.map(row => ({
      id: row.id.trim(),
      label: row.label.trim(),
      resolutions: [...row.resolutions],
    })),
  }
  // 清空标记与新密钥互斥：勾选清空时不再提交表单里可能残留的密钥
  if (values.clearApiKey) request.clearApiKey = true
  else {
    const apiKey = values.apiKey.trim()
    if (apiKey) request.apiKey = apiKey
  }
  return request
}

const SOURCE_LABELS: Record<ModelSettingSource, string> = {
  database: '已保存',
  env: '来自环境变量',
  default: '默认值',
}

export function describeSource(source: ModelSettingSource): string {
  return SOURCE_LABELS[source]
}

/** 已保存密钥的展示文案；接口只回传掩码 */
export function describeApiKeyState(
  view: Pick<ModelSettingsView, 'hasApiKey' | 'apiKeyMasked'>,
): string {
  if (!view.hasApiKey) return '尚未保存密钥'
  return view.apiKeyMasked ? `已保存：${view.apiKeyMasked}` : '已保存密钥'
}

/** 表单当前生效的本地引擎；未单独选择时跟随全局默认 */
export function describeEffectiveEngine(
  engines: Record<ModelSettingCapability, AgentEngineId | null>,
  capability: ModelSettingCapability,
  defaultEngine: AgentEngineId,
): string {
  const selected = engines[capability]
  const label = engineLabel(selected ?? defaultEngine)
  return selected ? label : `${label}（跟随全局默认）`
}

/** 某个环节当前实际使用的引擎或自定义模型说明 */
export function describeEngineChoice(
  engines: Record<ModelSettingCapability, AgentEngineId | null>,
  customModels: Record<CustomModelCapability, CustomModelFormValues | null>,
  capability: ModelSettingCapability,
  defaultEngine: AgentEngineId,
): string {
  if (capability !== ModelSettingCapability.PRODUCT_VIEWS) {
    const custom = customModels[capability as CustomModelCapability]
    if (custom) return `自定义大模型 · ${custom.model.trim() || '未填写模型名'}`
  }
  return describeEffectiveEngine(engines, capability, defaultEngine)
}

export function isBuiltinClipModel(id: string): boolean {
  return BUILTIN_CLIP_MODEL_IDS.includes(id)
}

/** 新增目录条目；展示名与画质在提交前已校验 */
export function appendClipModel(
  values: ModelSettingsFormValues,
  entry: VideoClipModelEntryInput,
): ModelSettingsFormValues {
  return {
    ...values,
    clipModels: [
      ...values.clipModels,
      { id: entry.id, label: entry.label, resolutions: [...entry.resolutions] },
    ],
  }
}

/** 删除自定义条目；内置条目不可删除 */
export function removeClipModel(
  values: ModelSettingsFormValues,
  id: string,
): ModelSettingsFormValues {
  if (isBuiltinClipModel(id)) return values
  return { ...values, clipModels: values.clipModels.filter(row => row.id !== id) }
}

export function hasClipModel(rows: readonly ClipModelFormRow[], id: string): boolean {
  return rows.some(row => row.id === id)
}

/** 保存前的可读提示；返回 null 表示可以提交 */
export function findFormProblem(values: ModelSettingsFormValues): string | null {
  for (const capability of CUSTOM_CAPABILITIES) {
    const custom = values.customModels[capability]
    if (!custom) continue
    const label = capability === CustomModelCapability.VIDEO_SCRIPT ? '脚本生成' : '视频分析'
    if (!custom.baseUrl.trim()) return `${label}：启用自定义模型时必须填写接口地址`
    if (!isHttpUrl(custom.baseUrl.trim()))
      return `${label}：接口地址需要 http:// 或 https:// 开头，且不能带用户名密码`
    if (!custom.model.trim()) return `${label}：启用自定义模型时必须填写模型名`
  }
  if (values.clipModels.length === 0) return '镜头模型目录至少要保留一个条目'
  const seen = new Set<string>()
  for (const row of values.clipModels) {
    const id = row.id.trim()
    if (seen.has(id)) return `模型标识「${id}」重复`
    seen.add(id)
    if (!row.label.trim()) return `请填写模型「${id}」的展示名`
    if (row.resolutions.length === 0) return `请为模型「${id}」至少选择一个画质`
    const entry = VideoClipModelEntrySchema.safeParse({
      id,
      label: row.label,
      resolutions: row.resolutions,
    })
    if (!entry.success)
      return `模型「${id}」的配置不合法：${entry.error.issues[0]?.message ?? '请检查标识与展示名'}`
  }
  return null
}
