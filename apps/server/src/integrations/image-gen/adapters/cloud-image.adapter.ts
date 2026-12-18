/**
 * @file 云端图像模型适配器
 * @description 通过模型运行时按任务定格的模型标识（缺失时退回默认图像模型）读取端点信息，按 API 格式选择 DashScope 原生或 OpenAI Images 协议生成角色三视图：有参考图或修改意见时走图像编辑，无图片时走文生图；负责超时、错误转换、结果下载与图片签名校验，下载结果只允许公网 http/https 地址，不把密钥写入日志或返回结构。
 */
import { setTimeout as sleep } from 'timers/promises'
import { z } from 'zod'
import { ModelApiFormat } from '@knowframe/shared'
import { sniffImage } from '@utils/image.util'
import { describeNetworkError, IntegrationError } from '../../integration.error'
import type { EngineInfo, ImageAsset } from '../../integration.types'
import { describeProviderError } from '../../provider-error'
import {
  imageEditUrl,
  imageText2ImageUrl,
  modelApiRoot,
  modelRequestUrl,
} from '../../model-endpoint'
import type { ImageModelConfig, ModelRuntime } from '../../model-runtime.port'
import type {
  GenerateCharacterSheetInput,
  GenerateCharacterSheetResult,
  GenerateShotReferenceInput,
  GenerateShotReferenceResult,
  ImageGenPort,
} from '../image-gen.port'

const CAPABILITY = 'image-gen'
const MAX_IMAGE_BYTES = 20 * 1024 * 1024
const POLL_INTERVAL_MS = 3_000
const POLL_TIMEOUT_MS = 300_000
const IMAGE_MIME: Record<ImageAsset['extension'], string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
}

const DashScopeTaskSchema = z.object({
  output: z
    .object({
      task_id: z.string().optional(),
      task_status: z.string().optional(),
      results: z.array(z.object({ url: z.string().optional() })).optional(),
      video_url: z.string().optional(),
    })
    .optional(),
  request_id: z.string().optional(),
})

const DashScopeMultimodalSchema = z.object({
  output: z.object({
    // 同步返回图片时带 choices；异步任务态只有 task_id，因此两者都可选
    choices: z
      .array(
        z.object({
          message: z.object({
            content: z.array(
              z.object({
                type: z.string().optional(),
                text: z.string().optional(),
                image: z.string().optional(),
              }),
            ),
          }),
        }),
      )
      .optional(),
    task_id: z.string().optional(),
  }),
  request_id: z.string().optional(),
})

const OpenAiImageSchema = z.object({
  data: z
    .array(
      z.object({
        b64_json: z.string().optional(),
        url: z.string().optional(),
      }),
    )
    .min(1),
})

export interface CloudImageAdapterOptions {
  runtime: ModelRuntime
  pollIntervalMs?: number
  pollTimeoutMs?: number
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

function dataUrl(image: ImageAsset): string {
  return `data:${IMAGE_MIME[image.extension]};base64,${image.bytes.toString('base64')}`
}

/** 只按字面量判断常见内网地址；域名解析到内网的情况由部署层出口策略兜底 */
function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '::' || host === '::1') return true
  if (host.startsWith('::ffff:')) return isPrivateHost(host.slice('::ffff:'.length))
  if (host.includes(':'))
    return host.startsWith('fc') || host.startsWith('fd') || /^fe[89ab]/.test(host)
  if (/^\d+$/.test(host)) {
    const value = Number(host)
    if (!Number.isSafeInteger(value) || value < 0 || value > 0xffffffff) return false
    return isPrivateHost(
      [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.'),
    )
  }
  const parts = host.split('.').map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255))
    return false
  const [a, b] = parts as [number, number, number, number]
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  )
}

/** 厂商返回的图片地址不可信：只允许 http/https 且不能指向本机或私有网段 */
function downloadUrlOf(raw: string): URL {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch (error) {
    throw new IntegrationError(CAPABILITY, '云端图像模型返回的图片地址不合法', false, {
      cause: error,
    })
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    parsed.username ||
    parsed.password ||
    isPrivateHost(parsed.hostname)
  )
    throw new IntegrationError(CAPABILITY, '云端图像模型返回的图片地址不在允许的公网范围内', false)
  return parsed
}

/** 三视图提示词：把角色说明、参考图角色与修改意见合成一段可复用文本 */
export function buildCharacterSheetPrompt(input: GenerateCharacterSheetInput): string {
  const lines = [
    '生成一张角色三视图设定图：在同一张横向画布上，从左到右依次画出该角色的正面、侧面（向右转 90°）与背面（转 180°）。',
    '',
    '## 角色说明',
    input.productDescription || '（无文字说明，以参考图片为准）',
  ]
  if (input.productImage)
    lines.push('', '## 参考图片', '第一张参考图片是角色外观依据，请保持长相、服装与配色一致。')
  if (input.previousSheet)
    lines.push('', '## 当前设定图', '在最后一张图片的基础上调整，保持三个视角的一致性。')
  if (input.note) lines.push('', '## 修改意见', input.note)
  lines.push(
    '',
    '## 要求',
    '- 三个视角是同一个角色：五官、发型、服装、配饰与比例一致，不要臆造参考图片中没有的结构。',
    '- 纯白背景、柔和棚拍光；不要文字、标注、尺寸线、水印或其他人。',
    '- 只输出一张图片。',
  )
  return lines.join('\n')
}

/** 分镜参考图提示词：把分镜画面与字幕、出场角色设定图、上一分镜参考图与任务风格合成一段可复用文本 */
export function buildShotReferencePrompt(input: GenerateShotReferenceInput): string {
  const lines = [
    '生成一张短视频分镜的首帧参考图：画面内容严格以当前分镜描述为准，构图、光线与人物状态都为这一镜的关键帧画面服务。',
    '',
    '## 当前分镜',
    input.shotDescription || '（无文字说明）',
  ]
  if (input.characterSheets.length > 0)
    lines.push(
      '',
      '## 角色设定图',
      '前几张图片是出场角色的设定图，只用来确定各角色的长相与服装；不要复刻设定图的排版、多视角布局或纯白背景。',
    )
  if (input.previousReference)
    lines.push(
      '',
      '## 上一分镜参考图',
      '最后一张图片是上一个分镜已生成的参考图，用来保持镜头衔接（同一场景、人物位置与光线连续），不是本镜头的最终画面。',
    )
  if (input.stylePrompt) lines.push('', '## 风格', input.stylePrompt)
  lines.push(
    '',
    '## 要求',
    '- 只输出一张图片，不要文字、字幕、水印或多余人物。',
    '- 不要出现分镜编号、画框或标注。',
  )
  return lines.join('\n')
}

export class CloudImageGenAdapter implements ImageGenPort {
  readonly engine: EngineInfo = { id: 'cloud-image', label: '云端图像模型' }
  private readonly runtime: ModelRuntime
  private readonly pollIntervalMs: number
  private readonly pollTimeoutMs: number

  constructor(options: CloudImageAdapterOptions) {
    this.runtime = options.runtime
    this.pollIntervalMs = options.pollIntervalMs ?? POLL_INTERVAL_MS
    this.pollTimeoutMs = options.pollTimeoutMs ?? POLL_TIMEOUT_MS
  }

  async generateCharacterSheet(
    input: GenerateCharacterSheetInput,
  ): Promise<GenerateCharacterSheetResult> {
    const startedAt = Date.now()
    const config = input.modelId
      ? await this.runtime.productViewModel(input.modelId)
      : this.runtime.currentProductViewModel()
    if (!config)
      throw new IntegrationError(
        CAPABILITY,
        '尚未配置角色设定图使用的云端图像模型或模型密钥，请先到模型设置中完成配置',
        false,
      )
    if (
      config.apiFormat !== ModelApiFormat.DASHSCOPE_IMAGE &&
      config.apiFormat !== ModelApiFormat.OPENAI_IMAGES
    )
      throw new IntegrationError(
        CAPABILITY,
        `图像模型「${config.label}」的 API 格式不是图像接口，无法生成角色设定图`,
        false,
      )
    this.assertCapabilities(config, input)
    const prompt = buildCharacterSheetPrompt(input)
    const images = [input.productImage, input.previousSheet].filter((image): image is ImageAsset =>
      Boolean(image),
    )
    const bytes =
      config.apiFormat === ModelApiFormat.DASHSCOPE_IMAGE
        ? await this.dashscopeGenerate(config, prompt, images, input.timeoutMs)
        : await this.openAiGenerate(config, prompt, images, input.timeoutMs)
    const sniffed = sniffImage(bytes)
    if (!sniffed)
      throw new IntegrationError(CAPABILITY, '云端图像模型返回的不是 PNG、JPEG 或 WebP 图片', false)
    return {
      image: { bytes, extension: sniffed.extension },
      engine: `${config.label}:${config.model}`.slice(0, 64),
      durationMs: Date.now() - startedAt,
    }
  }

  async generateShotReference(
    input: GenerateShotReferenceInput,
  ): Promise<GenerateShotReferenceResult> {
    const startedAt = Date.now()
    const config = input.modelId
      ? await this.runtime.shotReferenceViewModel(input.modelId)
      : this.runtime.currentShotReferenceViewModel()
    if (!config)
      throw new IntegrationError(
        CAPABILITY,
        '尚未配置分镜参考图使用的云端图像模型或模型密钥，请先到模型设置中完成配置',
        false,
      )
    if (
      config.apiFormat !== ModelApiFormat.DASHSCOPE_IMAGE &&
      config.apiFormat !== ModelApiFormat.OPENAI_IMAGES
    )
      throw new IntegrationError(
        CAPABILITY,
        `图像模型「${config.label}」的 API 格式不是图像接口，无法生成分镜参考图`,
        false,
      )
    const images: ImageAsset[] = [
      ...input.characterSheets,
      ...(input.previousReference ? [input.previousReference] : []),
    ]
    if (images.length > 0 && !config.supportsReferenceImages)
      throw new IntegrationError(CAPABILITY, `图像模型 ${config.label} 未声明支持参考图`, false)
    const prompt = buildShotReferencePrompt(input)
    const bytes =
      config.apiFormat === ModelApiFormat.DASHSCOPE_IMAGE
        ? await this.dashscopeGenerate(config, prompt, images, input.timeoutMs)
        : await this.openAiGenerate(config, prompt, images, input.timeoutMs)
    const sniffed = sniffImage(bytes)
    if (!sniffed)
      throw new IntegrationError(CAPABILITY, '云端图像模型返回的不是 PNG、JPEG 或 WebP 图片', false)
    return {
      image: { bytes, extension: sniffed.extension },
      engine: `${config.label}:${config.model}`.slice(0, 64),
      durationMs: Date.now() - startedAt,
    }
  }

  private assertCapabilities(config: ImageModelConfig, input: GenerateCharacterSheetInput): void {
    if ((input.productImage || input.previousSheet) && !config.supportsReferenceImages)
      throw new IntegrationError(CAPABILITY, `图像模型 ${config.label} 未声明支持参考图`, false)
    if (input.note && input.previousSheet && !config.supportsEdit)
      throw new IntegrationError(CAPABILITY, `图像模型 ${config.label} 未声明支持编辑`, false)
  }

  private async dashscopeGenerate(
    config: ImageModelConfig,
    prompt: string,
    images: ImageAsset[],
    timeoutMs: number,
  ): Promise<Buffer> {
    const root = modelApiRoot(config)
    if (images.length > 0) {
      const model = config.editModel ?? config.model
      const body = {
        model,
        input: {
          messages: [
            {
              role: 'user',
              content: [...images.map(image => ({ image: dataUrl(image) })), { text: prompt }],
            },
          ],
        },
        parameters: { negative_prompt: '低分辨率，畸形，多余手指，文字，水印', size: '1K' },
      }
      const raw = await this.requestJson(modelRequestUrl(config), config.apiKey, body, timeoutMs)
      const parsed = DashScopeMultimodalSchema.safeParse(raw)
      if (!parsed.success)
        throw new IntegrationError(
          CAPABILITY,
          `DashScope 图像响应结构不符合预期：${z.prettifyError(parsed.error)}`,
          false,
        )
      // 兼容两种响应形态：同步返回图片，或返回 task_id 由客户端轮询
      const imageContent = parsed.data.output.choices
        ?.flatMap(choice => choice.message.content)
        .find(item => item.type === 'image' && item.image)
      if (imageContent?.image) return this.download(imageContent.image, timeoutMs)
      if (parsed.data.output.task_id)
        return this.pollDashscopeTask(root, config.apiKey, parsed.data.output.task_id, timeoutMs)
      throw new IntegrationError(
        CAPABILITY,
        `DashScope 图像响应中没有图片地址或任务 id（request_id：${parsed.data.request_id ?? '未返回'}）`,
        false,
      )
    }
    const body = {
      model: config.model,
      input: { prompt, negative_prompt: '低分辨率，畸形，多余手指，文字，水印' },
      parameters: { size: '1024*1024', n: 1 },
    }
    // 文生图是异步任务，必须显式带上异步头，不能靠地址字符串嗅探
    const raw = await this.requestJson(imageText2ImageUrl(config), config.apiKey, body, timeoutMs, {
      asyncTask: true,
    })
    const parsed = DashScopeTaskSchema.safeParse(raw)
    const taskId = parsed.success ? parsed.data.output?.task_id : undefined
    if (!taskId) throw new IntegrationError(CAPABILITY, 'DashScope 文生图没有返回任务 id', false)
    return this.pollDashscopeTask(root, config.apiKey, taskId, timeoutMs)
  }

  private async pollDashscopeTask(
    root: string,
    apiKey: string,
    taskId: string,
    timeoutMs: number,
  ): Promise<Buffer> {
    const deadline = Date.now() + Math.min(timeoutMs, this.pollTimeoutMs)
    while (Date.now() < deadline) {
      const raw = await this.requestJson(
        `${root}/api/v1/tasks/${taskId}`,
        apiKey,
        undefined,
        timeoutMs,
        { method: 'GET' },
      )
      const parsed = DashScopeTaskSchema.safeParse(raw)
      if (!parsed.success)
        throw new IntegrationError(CAPABILITY, 'DashScope 任务响应结构不符合预期', true)
      const status = parsed.data.output?.task_status
      const url = parsed.data.output?.results?.[0]?.url ?? parsed.data.output?.video_url
      if (status === 'SUCCEEDED' && url) return this.download(url, timeoutMs)
      if (status === 'FAILED')
        throw new IntegrationError(CAPABILITY, 'DashScope 图像生成任务失败', false)
      await sleep(this.pollIntervalMs)
    }
    throw new IntegrationError(
      CAPABILITY,
      `DashScope 图像生成超时（${this.pollTimeoutMs}ms）`,
      true,
    )
  }

  private async openAiGenerate(
    config: ImageModelConfig,
    prompt: string,
    images: ImageAsset[],
    timeoutMs: number,
  ): Promise<Buffer> {
    if (images.length > 0) {
      const form = new FormData()
      form.append('model', config.editModel ?? config.model)
      form.append('prompt', prompt)
      images.forEach((image, index) =>
        form.append(
          'image[]',
          new Blob([new Uint8Array(image.bytes)], { type: IMAGE_MIME[image.extension] }),
          `image-${index + 1}.${image.extension}`,
        ),
      )
      const raw = await this.requestJson(imageEditUrl(config), config.apiKey, form, timeoutMs)
      return this.readOpenAiImage(raw, timeoutMs)
    }
    const raw = await this.requestJson(
      modelRequestUrl(config),
      config.apiKey,
      { model: config.model, prompt, size: '1024x1024', n: 1 },
      timeoutMs,
    )
    return this.readOpenAiImage(raw, timeoutMs)
  }

  private async readOpenAiImage(raw: unknown, timeoutMs: number): Promise<Buffer> {
    const parsed = OpenAiImageSchema.safeParse(raw)
    if (!parsed.success)
      throw new IntegrationError(CAPABILITY, 'OpenAI 图像响应结构不符合预期', false)
    const item = parsed.data.data[0]
    if (item?.b64_json) return Buffer.from(item.b64_json, 'base64')
    if (item?.url) return this.download(item.url, timeoutMs)
    throw new IntegrationError(CAPABILITY, 'OpenAI 图像响应中没有图片数据', false)
  }

  private async requestJson(
    url: string,
    apiKey: string,
    body: unknown,
    timeoutMs: number,
    options: { method?: 'GET' | 'POST'; asyncTask?: boolean } = {},
  ): Promise<unknown> {
    const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` }
    let payload: string | FormData | undefined
    if (body instanceof FormData) payload = body
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      if (options.asyncTask) headers['X-DashScope-Async'] = 'enable'
      payload = JSON.stringify(body)
    }
    let response: Response
    try {
      response = await fetch(url, {
        method: options.method ?? 'POST',
        headers,
        ...(payload ? { body: payload } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      const timeout = isTimeout(error)
      throw new IntegrationError(
        CAPABILITY,
        timeout
          ? `云端图像模型请求超时（${timeoutMs}ms）`
          : `无法连接云端图像模型：${describeNetworkError(error)}`,
        true,
        { cause: error },
      )
    }
    if (!response.ok) {
      const rawBody = await response.text().catch(() => '')
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500
      throw new IntegrationError(
        CAPABILITY,
        `云端图像生成失败：${describeProviderError(response.status, rawBody)}`,
        retryable,
      )
    }
    try {
      return await response.json()
    } catch (error) {
      throw new IntegrationError(CAPABILITY, '云端图像模型返回的不是合法 JSON', true, {
        cause: error,
      })
    }
  }

  private async download(url: string, timeoutMs: number): Promise<Buffer> {
    const parsed = downloadUrlOf(url)
    let response: Response
    try {
      response = await fetch(parsed, { signal: AbortSignal.timeout(timeoutMs) })
    } catch (error) {
      throw new IntegrationError(
        CAPABILITY,
        `下载生成图片失败：${describeNetworkError(error)}`,
        true,
        {
          cause: error,
        },
      )
    }
    if (!response.ok)
      throw new IntegrationError(CAPABILITY, `下载生成图片返回 HTTP ${response.status}`, true)
    const length = Number(response.headers.get('content-length') ?? '0')
    if (length > MAX_IMAGE_BYTES)
      throw new IntegrationError(CAPABILITY, '生成图片超过大小上限', false)
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.length > MAX_IMAGE_BYTES)
      throw new IntegrationError(CAPABILITY, '生成图片超过大小上限', false)
    return bytes
  }
}
