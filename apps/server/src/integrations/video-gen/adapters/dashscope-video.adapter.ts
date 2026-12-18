/**
 * @file DashScope 视频生成适配器
 * @description 通过阿里云百炼 Wan 视频接口完成异步生成：创建任务、轮询状态、下载结果；把首帧与参考图映射为 media 数组（同时存在首帧与参考图时按参考图处理，保持提示词编号一致），负责超时、错误转换、响应校验与结果域名限制，不因轮询失败重复创建付费任务。
 */
import { createHash } from 'crypto'
import { z } from 'zod'
import { ModelApiFormat, VideoClipResolution, VideoClipStatus } from '@knowframe/shared'
import { describeNetworkError, IntegrationError } from '../../integration.error'
import { modelApiRoot, modelRequestUrl } from '../../model-endpoint'
import { describeProviderError } from '../../provider-error'
import { VideoGenSubmissionRejectedError } from '../video-gen.error'
import type { EngineInfo } from '../../integration.types'
import type { ModelRuntime } from '../../model-runtime.port'
import {
  VideoGenRequestSchema,
  type VideoGenAssets,
  type VideoGenImageRef,
  type VideoGenInput,
  type VideoGenPort,
  type VideoGenRequest,
  type VideoGenStatus,
} from '../video-gen.port'

const CAPABILITY = 'video-gen'
const API_VERSION = 'dashscope-video-v1'
const DEFAULT_POLL_INTERVAL_MS = 5_000
const DEFAULT_MAX_VIDEO_BYTES = 200 * 1024 * 1024
const IMAGE_MIME: Record<VideoGenImageRef['extension'], string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
}

const TaskSchema = z.object({
  output: z
    .object({
      task_id: z.string().optional(),
      task_status: z.string().optional(),
      video_url: z.string().optional(),
      message: z.string().optional(),
      code: z.string().optional(),
    })
    .optional(),
  request_id: z.string().optional(),
  message: z.string().optional(),
})

export interface DashScopeVideoOptions {
  runtime: ModelRuntime
  requestTimeoutMs?: number
  pollIntervalMs?: number
  maxVideoBytes?: number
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

function digestOf(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

function dataUrl(bytes: Buffer, extension: VideoGenImageRef['extension']): string {
  return `data:${IMAGE_MIME[extension]};base64,${bytes.toString('base64')}`
}

interface MediaItem {
  type: 'reference_image' | 'first_frame'
  url: string
}

export class DashScopeVideoAdapter implements VideoGenPort {
  readonly engine: EngineInfo = { id: 'dashscope', label: '阿里云百炼 · Wan 视频生成' }
  private readonly runtime: ModelRuntime
  private readonly requestTimeoutMs: number
  private readonly pollIntervalMs: number
  private readonly maxVideoBytes: number

  constructor(options: DashScopeVideoOptions) {
    this.runtime = options.runtime
    this.requestTimeoutMs = options.requestTimeoutMs ?? 120_000
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
    this.maxVideoBytes = options.maxVideoBytes ?? DEFAULT_MAX_VIDEO_BYTES
  }

  async prepare(input: VideoGenInput): Promise<VideoGenRequest> {
    const config = this.runtime.currentClipModel(input.model ?? null)
    if (!config)
      throw new IntegrationError(
        CAPABILITY,
        '尚未配置镜头生成使用的云端视频模型或厂商密钥，请先到模型设置中完成配置',
        false,
      )
    if (config.apiFormat !== ModelApiFormat.DASHSCOPE_VIDEO)
      throw new IntegrationError(
        CAPABILITY,
        `视频模型「${config.label}」的 API 格式不是 DashScope 异步视频，无法用于镜头生成`,
        false,
      )
    const resolution = input.resolution ?? config.resolutions[0] ?? VideoClipResolution.P720
    return VideoGenRequestSchema.parse({
      ...input,
      ...(input.audio === true ? { audio: true } : {}),
      provider: 'dashscope',
      endpoint: modelRequestUrl(config),
      apiRoot: modelApiRoot(config),
      remoteModel: config.model,
      apiVersion: API_VERSION,
      model: input.model ?? config.id,
      resolution,
    })
  }

  async submit(
    request: VideoGenRequest,
    _requestId: string,
    assets?: VideoGenAssets,
  ): Promise<string> {
    const apiKey = this.apiKeyOf(request)
    const media = this.buildMedia(request, assets)
    const body = {
      model: request.remoteModel,
      input: {
        prompt: request.description,
        ...(media.length > 0 ? { media } : {}),
      },
      parameters: {
        resolution: request.resolution,
        ratio: request.aspectRatio,
        duration: request.durationSec,
        prompt_extend: false,
        watermark: false,
      },
    }
    let raw: unknown
    try {
      raw = await this.requestJson(request.endpoint, apiKey, body, true)
    } catch (error) {
      // 创建任务的 4xx 是确定性拒绝；网络错误与 5xx 仍保持可重试，由队列或恢复逻辑处理
      if (error instanceof IntegrationError && !error.retryable)
        throw new VideoGenSubmissionRejectedError(error.message)
      throw error
    }
    const parsed = TaskSchema.safeParse(raw)
    const taskId = parsed.success ? parsed.data.output?.task_id : undefined
    if (!taskId) {
      const detail = parsed.success
        ? (parsed.data.output?.message ?? parsed.data.message ?? '没有返回任务 id')
        : z.prettifyError(parsed.error)
      throw new IntegrationError(CAPABILITY, `DashScope 视频创建任务失败：${detail}`, false)
    }
    return taskId
  }

  /** DashScope 没有按业务请求键查询任务的接口，响应丢失时只能保持未知 */
  async findSubmission(): Promise<string | null> {
    return null
  }

  async getStatus(request: VideoGenRequest, externalId: string): Promise<VideoGenStatus> {
    const raw = await this.requestJson(
      `${request.apiRoot}/api/v1/tasks/${externalId}`,
      this.apiKeyOf(request),
      undefined,
      false,
      'GET',
    )
    const parsed = TaskSchema.safeParse(raw)
    if (!parsed.success)
      throw new IntegrationError(CAPABILITY, 'DashScope 任务响应结构不符合预期', true)
    const status = parsed.data.output?.task_status
    if (status === 'SUCCEEDED')
      return { status: VideoClipStatus.GENERATED, providerTaskId: externalId }
    if (status === 'FAILED')
      return {
        status: VideoClipStatus.FAILED,
        providerTaskId: externalId,
        error: parsed.data.output?.message ?? 'DashScope 视频生成失败',
      }
    if (status === 'PENDING' || status === 'RUNNING')
      return { status: VideoClipStatus.RUNNING, providerTaskId: externalId }
    return { status: VideoClipStatus.UNKNOWN, providerTaskId: externalId }
  }

  async getResult(request: VideoGenRequest, externalId: string): Promise<Buffer> {
    const raw = await this.requestJson(
      `${request.apiRoot}/api/v1/tasks/${externalId}`,
      this.apiKeyOf(request),
      undefined,
      false,
      'GET',
    )
    const parsed = TaskSchema.safeParse(raw)
    if (!parsed.success || !parsed.data.output?.video_url)
      throw new IntegrationError(CAPABILITY, 'DashScope 任务结果中没有视频地址', false)
    return this.download(parsed.data.output.video_url)
  }

  private apiKeyOf(request: VideoGenRequest): string {
    const model = this.runtime.currentVideoModel(request.model)
    if (!model)
      throw new IntegrationError(
        CAPABILITY,
        `视频模型「${request.model}」已被删除或缺少 API key，请到模型设置中检查`,
        false,
      )
    return model.apiKey
  }

  /** 同时有首帧与参考图时，首帧按参考图发送，保证提示词中的图1、图2…编号一致 */
  private buildMedia(request: VideoGenRequest, assets?: VideoGenAssets): MediaItem[] {
    const media: MediaItem[] = []
    if (request.firstFrame && request.references) {
      media.push({ type: 'reference_image', url: this.imageUrl(request.firstFrame, assets?.firstFrame) })
      request.references.forEach((ref, index) => {
        media.push({ type: 'reference_image', url: this.imageUrl(ref, assets?.references?.[index]) })
      })
      return media
    }
    if (request.firstFrame) {
      media.push({ type: 'first_frame', url: this.imageUrl(request.firstFrame, assets?.firstFrame) })
      return media
    }
    request.references?.forEach((ref, index) => {
      media.push({ type: 'reference_image', url: this.imageUrl(ref, assets?.references?.[index]) })
    })
    return media
  }

  private imageUrl(ref: VideoGenImageRef, bytes: Buffer | undefined): string {
    if (!bytes)
      throw new IntegrationError(CAPABILITY, `缺少参考图 ${ref.key} 的图片字节，无法提交`, false)
    if (digestOf(bytes) !== ref.sha256)
      throw new IntegrationError(CAPABILITY, `参考图 ${ref.key} 的内容与快照哈希不一致`, false)
    return dataUrl(bytes, ref.extension)
  }

  private async requestJson(
    url: string,
    apiKey: string,
    body: unknown,
    asyncTask: boolean,
    method: 'GET' | 'POST' = 'POST',
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    }
    let payload: string | undefined
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      if (asyncTask) headers['X-DashScope-Async'] = 'enable'
      payload = JSON.stringify(body)
    }
    let response: Response
    try {
      response = await fetch(url, {
        method,
        headers,
        ...(payload ? { body: payload } : {}),
        signal: AbortSignal.timeout(this.requestTimeoutMs),
      })
    } catch (error) {
      const timeout = isTimeout(error)
      throw new IntegrationError(
        CAPABILITY,
        timeout
          ? 'DashScope 视频请求超时'
          : `无法连接 DashScope 视频服务：${describeNetworkError(error)}`,
        true,
        { cause: error },
      )
    }
    if (!response.ok) {
      const rawBody = await response.text().catch(() => '')
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500
      throw new IntegrationError(
        CAPABILITY,
        `阿里云百炼视频生成失败：${describeProviderError(response.status, rawBody)}`,
        retryable,
      )
    }
    try {
      return await response.json()
    } catch (error) {
      throw new IntegrationError(CAPABILITY, 'DashScope 返回的不是合法 JSON', true, { cause: error })
    }
  }

  private async download(url: string): Promise<Buffer> {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch (error) {
      throw new IntegrationError(CAPABILITY, 'DashScope 返回的视频地址不合法', false, { cause: error })
    }
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.aliyuncs.com'))
      throw new IntegrationError(CAPABILITY, 'DashScope 返回的视频地址不在允许的域名内', false)
    let response: Response
    try {
      response = await fetch(parsed, { signal: AbortSignal.timeout(this.requestTimeoutMs) })
    } catch (error) {
      throw new IntegrationError(CAPABILITY, `下载视频失败：${describeNetworkError(error)}`, true, {
        cause: error,
      })
    }
    if (!response.ok)
      throw new IntegrationError(CAPABILITY, `下载视频返回 HTTP ${response.status}`, true)
    const length = Number(response.headers.get('content-length') ?? '0')
    if (length > this.maxVideoBytes)
      throw new IntegrationError(CAPABILITY, '生成的视频超过大小上限', false)
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.length > this.maxVideoBytes)
      throw new IntegrationError(CAPABILITY, '生成的视频超过大小上限', false)
    return bytes
  }
}

/** 轮询间隔提供给队列层复用的默认值 */
export const DASHSCOPE_VIDEO_POLL_INTERVAL_MS = DEFAULT_POLL_INTERVAL_MS
