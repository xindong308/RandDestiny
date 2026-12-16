/**
 * @file 异步视频素材生成接口
 * @description 业务模块持久化请求快照与任务引用；适配器负责提交、核对状态与下载，禁止隐式重提付费任务。画质与模型由调用方按任务选择（模型是模型设置目录中的标识，未选择时由调用方按默认值解析后传入），快照记录厂商、任务地址、远端模型、接口版本与图片哈希，不包含 API key。
 */
import { z } from 'zod'
import {
  VideoAspectRatio,
  VideoClipModelIdSchema,
  VideoClipResolution,
  VideoClipStatus,
} from '@knowframe/shared'
import type { EngineInfo } from '../integration.types'

export const VIDEO_GEN_PORT = Symbol('VIDEO_GEN_PORT')

/** 快照中的图片：只记录存储位置与内容哈希 */
export const VideoGenImageRefSchema = z.object({
  key: z.string().min(1).max(300),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  extension: z.enum(['png', 'jpg', 'webp']),
})
export type VideoGenImageRef = z.infer<typeof VideoGenImageRefSchema>

const VideoGenInputObjectSchema = z.object({
  description: z.string().trim().min(1).max(12000),
  durationSec: z.number().int().min(2).max(45),
  aspectRatio: z.enum(VideoAspectRatio),
  resolution: z.enum(VideoClipResolution).optional(),
  /** 模型设置目录中的镜头模型标识 */
  model: VideoClipModelIdSchema.optional(),
  /** 是否生成画面原生声音（环境声、动作声）；缺省等同 false */
  audio: z.boolean().optional(),
  /** 图生视频的首帧图片 */
  firstFrame: VideoGenImageRefSchema.optional(),
  /** 参考图生视频的参考图，顺序对应提示词中的 图1、图2… */
  references: z.array(VideoGenImageRefSchema).min(1).max(50).optional(),
})

const exclusiveGuides = (input: { firstFrame?: unknown; references?: unknown }): boolean =>
  !(input.firstFrame && input.references)
const EXCLUSIVE_GUIDES_ERROR = { message: '首帧图与参考图不能同时使用', path: ['references'] }

export const VideoGenInputSchema = VideoGenInputObjectSchema.refine(
  exclusiveGuides,
  EXCLUSIVE_GUIDES_ERROR,
)
export type VideoGenInput = z.infer<typeof VideoGenInputSchema>

/** 云端视频请求快照：不包含 API key，重试时按模型标识重新解析密钥 */
export const VideoGenRequestSchema = VideoGenInputObjectSchema.extend({
  provider: z.enum(['mock', 'dashscope']),
  /** 任务创建地址：条目为 full 模式时是完整 URL，base 模式时已拼好标准路径 */
  endpoint: z.string().min(1),
  /** 任务查询根地址，用于轮询与取结果 */
  apiRoot: z.string().min(1),
  remoteModel: z.string().min(1),
  apiVersion: z.string().min(1),
  model: VideoClipModelIdSchema,
  resolution: z.enum(VideoClipResolution),
}).refine(exclusiveGuides, EXCLUSIVE_GUIDES_ERROR)
export type VideoGenRequest = z.infer<typeof VideoGenRequestSchema>

export interface VideoGenSpec {
  resolution: VideoClipResolution
  /** 模型设置目录中的镜头模型标识；旧快照可能没有记录 */
  model: string | null
}

/** 旧快照未记录分辨率时按 720P 生成；未记录模型时返回 null，由页面按「未记录模型」展示 */
export function resolveVideoGenSpec(
  input: Pick<VideoGenInput, 'resolution' | 'model'>,
): VideoGenSpec {
  return {
    resolution: input.resolution ?? VideoClipResolution.P720,
    model: input.model ?? null,
  }
}

export function describeVideoGenRequest(request: VideoGenRequest): VideoGenSpec | null {
  if (request.provider === 'mock') return null
  return resolveVideoGenSpec(request)
}

export interface VideoGenAssets {
  firstFrame?: Buffer
  /** 与快照 references 同序的图片字节 */
  references?: Buffer[]
}

export interface VideoGenStatus {
  status:
    | typeof VideoClipStatus.RUNNING
    | typeof VideoClipStatus.GENERATED
    | typeof VideoClipStatus.FAILED
    | typeof VideoClipStatus.UNKNOWN
  providerTaskId?: string
  error?: string
}

export interface VideoGenPort {
  readonly engine: EngineInfo
  prepare(input: VideoGenInput): Promise<VideoGenRequest>
  /** 请求带首帧或参考图时，assets 中必须是与快照哈希一致的图片字节 */
  submit(request: VideoGenRequest, requestId: string, assets?: VideoGenAssets): Promise<string>
  findSubmission(request: VideoGenRequest, requestId: string): Promise<string | null>
  getStatus(request: VideoGenRequest, externalId: string): Promise<VideoGenStatus>
  getResult(request: VideoGenRequest, externalId: string): Promise<Buffer>
}
