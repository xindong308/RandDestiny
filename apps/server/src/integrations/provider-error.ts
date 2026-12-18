/**
 * @file 厂商错误可读化
 * @description 把厂商返回的非 2xx 响应体（通常是 JSON）解析为可读的短句：已知错误码映射为中文提示，未命中时只保留 code 与截断后的 message，绝不把整段原始响应体透出给业务层与前端。纯函数，不做网络请求。
 */

/** 常见厂商错误码到可读中文的映射；未列出的错误码走 code + message 或 HTTP 状态回退 */
const KNOWN_ERROR_MESSAGES: Record<string, string> = {
  Arrearage: '账户欠费，请先充值并确认账户状态后重试',
  InvalidApiKey: 'API 密钥无效，请检查模型设置中的密钥',
  DataInspectionFailed: '内容未通过平台审核，请调整后重试',
  Throttling: '请求过于频繁，请稍后重试',
}

/** 单个字段的最大展示长度，超出用省略号截断 */
const MAX_MESSAGE_LENGTH = 120

function readString(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null || !(key in value)) return undefined
  const field = (value as Record<string, unknown>)[key]
  return typeof field === 'string' && field.length > 0 ? field : undefined
}

function truncate(text: string): string {
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…` : text
}

/**
 * 把厂商错误响应体转为可读短句。rawBody 可能是 JSON（含 code/message）或纯文本；
 * 任何分支都不会把原始响应体整段拼进结果。
 */
export function describeProviderError(status: number, rawBody: string): string {
  let code: string | undefined
  let message: string | undefined
  try {
    const parsed: unknown = JSON.parse(rawBody)
    code = readString(parsed, 'code')
    message = readString(parsed, 'message')
  } catch {
    code = undefined
    message = undefined
  }
  if (code) {
    const friendly = KNOWN_ERROR_MESSAGES[code]
    if (friendly) return friendly
  }
  if (code && message) return truncate(`${code}：${message}`)
  if (code) return `服务返回错误（${code}）`
  if (message) return truncate(message)
  return `服务返回 HTTP ${status}`
}