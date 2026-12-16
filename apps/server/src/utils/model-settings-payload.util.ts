/**
 * @file 模型设置旧结构转换工具
 * @description 供迁移与单测复用：把「厂商连接 + 模型目录」的旧 payload 转成逐模型端点结构，以及修正/回滚百炼文本模型的兼容模式端点。纯函数，不访问数据库。
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const DASHSCOPE_HOST = 'dashscope.aliyuncs.com'
const COMPATIBLE_SUFFIX = '/compatible-mode/v1'

/** 旧结构里模型类型与连接预设决定了现在使用哪种 API 格式 */
function apiFormatOf(model: Record<string, unknown>, provider: Record<string, unknown>): string {
  if (model.kind === 'image')
    return provider.presetId === 'dashscope' ? 'dashscope-image' : 'openai-images'
  if (model.kind === 'video') return 'dashscope-video'
  return 'openai-chat-completions'
}

/** 百炼的文本模型必须指向兼容模式基址，否则升级后请求 404 */
function endpointOf(model: Record<string, unknown>, provider: Record<string, unknown>): string {
  const baseUrl = String(provider.baseUrl).trim().replace(/\/+$/, '')
  return model.kind === 'llm' && provider.presetId === 'dashscope'
    ? `${baseUrl}${COMPATIBLE_SUFFIX}`
    : baseUrl
}

function readApiKey(provider: Record<string, unknown>): string | null {
  const apiKey = provider.apiKey
  return typeof apiKey === 'string' && apiKey.trim() ? apiKey : null
}

/** 指向已丢弃模型的默认值必须清空，否则读取时会整行回退空配置 */
function normalizeDefaults(defaults: unknown, keptIds: Set<string>): Record<string, unknown> {
  const source = isRecord(defaults) ? defaults : {}
  const next: Record<string, unknown> = { ...source }
  for (const capability of ['video-script', 'video-analysis', 'product-views', 'clip-generation']) {
    const id = next[capability]
    if (typeof id === 'string' && !keptIds.has(id)) next[capability] = null
  }
  if (typeof next.clipResolution !== 'string') next.clipResolution = '720P'
  return next
}

/**
 * 把旧 payload 转换成逐模型端点结构；已是新结构或内容不是对象时返回 null。
 * 只剩连接没有模型时也返回结果，用于清理旧结构与残留密钥。
 */
export function migrateModelSettingsPayload(payload: unknown): {
  payload: Record<string, unknown>
  dropped: number
} | null {
  if (!isRecord(payload)) return null
  const rawModels = Array.isArray(payload.models) ? payload.models.filter(isRecord) : []
  const providers = Array.isArray(payload.providers) ? payload.providers.filter(isRecord) : []
  if (providers.length === 0 && rawModels.every(model => typeof model.apiFormat === 'string'))
    return null
  const providerById = new Map(providers.map(provider => [provider.id, provider]))
  const models: Record<string, unknown>[] = []
  let dropped = 0
  for (const model of rawModels) {
    const provider = providerById.get(model.providerId)
    if (!isRecord(provider) || typeof provider.baseUrl !== 'string' || !provider.baseUrl.trim()) {
      dropped += 1
      continue
    }
    const { providerId: _providerId, ...rest } = model
    models.push({
      ...rest,
      apiFormat: apiFormatOf(model, provider),
      endpoint: endpointOf(model, provider),
      endpointMode: 'base',
      apiKey: readApiKey(provider),
    })
  }
  return {
    payload: {
      models,
      defaults: normalizeDefaults(payload.defaults, new Set(models.map(model => String(model.id)))),
    },
    dropped,
  }
}

function isDashscopeChatModel(model: Record<string, unknown>): boolean {
  if (model.apiFormat !== 'openai-chat-completions' || typeof model.endpoint !== 'string')
    return false
  return model.endpoint.includes(DASHSCOPE_HOST) && !model.endpoint.includes('/compatible-mode/')
}

/** 给需要修正的模型补齐兼容模式前缀；没有可修正项时返回 null */
export function restoreDashscopeChatEndpoint(
  payload: unknown,
): { payload: Record<string, unknown>; changed: number } | null {
  if (!isRecord(payload) || !Array.isArray(payload.models)) return null
  let changed = 0
  const models = payload.models.map(model => {
    if (!isRecord(model) || !isDashscopeChatModel(model)) return model
    changed += 1
    return {
      ...model,
      endpoint: `${String(model.endpoint).trim().replace(/\/+$/, '')}${COMPATIBLE_SUFFIX}`,
    }
  })
  return changed > 0 ? { payload: { ...payload, models }, changed } : null
}

/** 移除追加的兼容模式前缀，供回滚使用 */
export function removeDashscopeChatEndpoint(
  payload: unknown,
): { payload: Record<string, unknown>; changed: number } | null {
  if (!isRecord(payload) || !Array.isArray(payload.models)) return null
  let changed = 0
  const models = payload.models.map(model => {
    if (
      !isRecord(model) ||
      model.apiFormat !== 'openai-chat-completions' ||
      typeof model.endpoint !== 'string' ||
      !model.endpoint.includes(DASHSCOPE_HOST) ||
      !model.endpoint.endsWith(COMPATIBLE_SUFFIX)
    )
      return model
    changed += 1
    return { ...model, endpoint: model.endpoint.slice(0, -COMPATIBLE_SUFFIX.length) }
  })
  return changed > 0 ? { payload: { ...payload, models }, changed } : null
}
