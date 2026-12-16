/**
 * @file OpenAI 兼容文本模型适配器
 * @description 完成短剧脚本编写与视频分析：按条目的 API 格式与请求地址发起 Chat Completions 请求（full 模式原样使用、base 模式拼接 /chat/completions），要求模型返回 JSON（response_format），再从回复文本中提取 JSON 并按调用方给出的 JSON Schema 校验顶层结构与必填字段；参考图片与关键帧以 base64 data URL 随消息传入。模型、接口地址与密钥在每次调用时从 MODEL_RUNTIME 读取，不保存启动时的快照。
 */
import { ModelApiFormat } from '@knowframe/shared'
import { z } from 'zod'
import { IntegrationError, describeNetworkError } from '../../integration.error'
import type { EngineInfo, ImageAsset } from '../../integration.types'
import { modelRequestUrl } from '../../model-endpoint'
import type { ModelRuntime } from '../../model-runtime.port'
import {
  AgentCapability,
  type AnalyzeVideoInput,
  type DraftVideoScriptInput,
  type DraftVideoScriptResult,
  type StructuredOutputResult,
} from '../agent.port'

const CAPABILITY = 'agent'
/** 云端模型在引擎信息中的 id；label 用当前模型名 */
const CLOUD_ENGINE_ID = 'cloud'
const DEFAULT_ENGINE_LABEL = '云端文本模型'
/** 数据库列 scriptEngine / renderEngine 的长度上限 */
const ENGINE_NAME_MAX = 64
const EXCERPT_LENGTH = 300

const SYSTEM_PROMPT = [
  '你是短剧脚本与视频分析助手。',
  '只输出一个 JSON 对象：不要输出解释文字，不要包裹 Markdown 代码块。',
  'JSON 必须包含用户消息要求的全部字段；无法确定的字段用 null。',
].join('\n')

const IMAGE_MIME: Record<ImageAsset['extension'], string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
}

/** 只取回复正文：部分兼容实现把 content 写成数组分段 */
const ChatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.union([
            z.string(),
            z.array(z.object({ type: z.string().optional(), text: z.string().optional() })),
          ]),
        }),
      }),
    )
    .min(1),
})

export interface OpenAiCompatibleOptions {
  /** 每次调用按能力读取当前的文本模型配置 */
  runtime: ModelRuntime
  /** 单次请求的最长时间上限；默认完全使用调用方给出的超时 */
  maxTimeoutMs?: number
}

/** fetch 超时抛出的是 DOMException，跨 realm 时 instanceof Error 不成立，按 name 判断 */
function isTimeout(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  )
}

function excerpt(text: string): string {
  return text.slice(0, EXCERPT_LENGTH)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function dataUrl(image: ImageAsset): string {
  return `data:${IMAGE_MIME[image.extension]};base64,${image.bytes.toString('base64')}`
}

/** JSON Schema 的顶层必填字段，用于拦截结构明显不合约定的输出 */
function requiredKeysOf(schema: Record<string, unknown>): string[] {
  const required = schema.required
  return Array.isArray(required)
    ? required.filter((key): key is string => typeof key === 'string')
    : []
}

/** 允许 ```json 代码块或前后带说明文字，取第一个到最后一个花括号之间的内容 */
function extractJson(text: string): string {
  const trimmed = text.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed)
  if (fenced?.[1]) return fenced[1]
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  return start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed
}

/**
 * 解析结构化输出：不是 JSON、不是对象或缺少必填字段都不可重试——
 * 同样的提示词再次请求大概率得到同样的结果，静默降级会产出不可预期的成片。
 */
export function parseStructuredOutput(
  text: string,
  outputSchema: Record<string, unknown>,
): Record<string, unknown> {
  let raw: unknown
  try {
    raw = JSON.parse(extractJson(text))
  } catch (error) {
    throw new IntegrationError(CAPABILITY, `云端文本模型返回的不是 JSON：${excerpt(text)}`, false, {
      cause: error,
    })
  }
  if (!isPlainObject(raw)) {
    throw new IntegrationError(
      CAPABILITY,
      `云端文本模型没有返回 JSON 对象：${excerpt(text)}`,
      false,
    )
  }
  const missing = requiredKeysOf(outputSchema).filter(key => raw[key] === undefined)
  if (missing.length > 0) {
    throw new IntegrationError(
      CAPABILITY,
      `云端文本模型输出不符合约定，缺少字段：${missing.join('、')}`,
      false,
    )
  }
  return raw
}

export class OpenAiCompatibleAgentAdapter {
  constructor(private readonly options: OpenAiCompatibleOptions) {}

  get engine(): EngineInfo {
    return this.engineInfo(AgentCapability.VIDEO_SCRIPT)
  }

  engineOf(capability: AgentCapability): EngineInfo {
    return this.engineInfo(capability)
  }

  async draftVideoScript(input: DraftVideoScriptInput): Promise<DraftVideoScriptResult> {
    const startedAt = Date.now()
    const text = await this.complete({
      capability: AgentCapability.VIDEO_SCRIPT,
      prompt: input.prompt,
      images: input.image ? [{ label: '参考图片', image: input.image }] : [],
      timeoutMs: input.timeoutMs,
    })
    return {
      draft: parseStructuredOutput(text, input.outputSchema),
      engine: this.engineName(AgentCapability.VIDEO_SCRIPT),
      durationMs: Date.now() - startedAt,
    }
  }

  async analyzeVideo(input: AnalyzeVideoInput): Promise<StructuredOutputResult> {
    const startedAt = Date.now()
    const text = await this.complete({
      capability: AgentCapability.VIDEO_ANALYSIS,
      prompt: input.prompt,
      images: input.frames.map((image, index) => ({ label: `关键帧 ${index + 1}`, image })),
      timeoutMs: input.timeoutMs,
    })
    return {
      output: parseStructuredOutput(text, input.outputSchema),
      engine: this.engineName(AgentCapability.VIDEO_ANALYSIS),
      durationMs: Date.now() - startedAt,
    }
  }

  private engineInfo(capability: AgentCapability): EngineInfo {
    const config = this.configOf(capability)
    return { id: CLOUD_ENGINE_ID, label: config?.model || DEFAULT_ENGINE_LABEL }
  }

  /** 记入业务记录的引擎名：带上模型名便于回溯本次用的哪个模型 */
  private engineName(capability: AgentCapability): string {
    const config = this.configOf(capability)
    return config?.model
      ? `${CLOUD_ENGINE_ID}:${config.model}`.slice(0, ENGINE_NAME_MAX)
      : CLOUD_ENGINE_ID
  }

  /** 读取当前能力的模型配置；未配置时返回 null，由调用处转换为统一接入错误 */
  private configOf(capability: AgentCapability) {
    return this.options.runtime.currentAgentModel(capability)
  }

  private async complete(input: {
    capability: AgentCapability
    prompt: string
    images: { label: string; image: ImageAsset }[]
    timeoutMs: number
  }): Promise<string> {
    const config = this.options.runtime.currentAgentModel(input.capability)
    if (!config) {
      throw new IntegrationError(
        CAPABILITY,
        '尚未配置该环节使用的云端文本模型或模型密钥，请先到模型设置中完成配置',
        false,
      )
    }
    if (config.apiFormat !== ModelApiFormat.OPENAI_CHAT)
      throw new IntegrationError(
        CAPABILITY,
        `文本模型「${config.label}」的 API 格式不是 OpenAI Chat Completions，无法用于文本生成`,
        false,
      )
    const timeoutMs = this.options.maxTimeoutMs
      ? Math.min(input.timeoutMs, this.options.maxTimeoutMs)
      : input.timeoutMs
    const content = [
      { type: 'text', text: input.prompt },
      ...input.images.flatMap(({ label, image }) => [
        { type: 'text', text: `图片（${label}）：` },
        { type: 'image_url', image_url: { url: dataUrl(image) } },
      ]),
    ]
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`

    let response: Response
    try {
      response = await fetch(modelRequestUrl(config), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content },
          ],
          response_format: { type: 'json_object' },
          stream: false,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      const timeout = isTimeout(error)
      throw new IntegrationError(
        CAPABILITY,
        timeout
          ? `云端文本模型请求超时（${timeoutMs}ms）`
          : `无法连接云端文本模型：${describeNetworkError(error)}`,
        true,
        { cause: error },
      )
    }

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 200)
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500
      throw new IntegrationError(
        CAPABILITY,
        `云端文本模型返回 HTTP ${response.status}：${detail}`,
        retryable,
      )
    }

    let raw: unknown
    try {
      raw = await response.json()
    } catch (error) {
      throw new IntegrationError(CAPABILITY, '云端文本模型返回的不是合法 JSON 响应', true, {
        cause: error,
      })
    }
    const parsed = ChatCompletionSchema.safeParse(raw)
    if (!parsed.success) {
      throw new IntegrationError(
        CAPABILITY,
        `云端文本模型响应结构不符合预期：${z.prettifyError(parsed.error)}`,
        false,
      )
    }
    const rawContent = parsed.data.choices[0]?.message.content
    const text =
      typeof rawContent === 'string'
        ? rawContent
        : (rawContent ?? []).map(part => part.text ?? '').join('')
    if (!text.trim()) {
      throw new IntegrationError(CAPABILITY, '云端文本模型返回了空内容', false)
    }
    return text
  }
}
