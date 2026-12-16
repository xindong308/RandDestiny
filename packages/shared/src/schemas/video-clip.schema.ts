/**
 * @file 镜头素材响应 schema
 * @description 定义生成任务下的素材进度与预览；不暴露工作流内部节点、厂商凭据或素材存储路径。
 */
import { z } from 'zod'
import { VideoClipResolution, VideoClipStatus } from '../enums/video-clip.enum'
import { VideoClipModelIdSchema } from './model-settings.schema'

export const VideoClipSchema = z.object({
  id: z.uuid(),
  generationId: z.uuid(),
  /** 镜头序号；整段一次生成的素材为 WHOLE_VIDEO_SHOT_INDEX（-1） */
  shotIndex: z.number().int().min(-1),
  status: z.enum(VideoClipStatus),
  /** 提交时记录的接口版本；旧快照可能显示 legacy */
  apiVersion: z.string(),
  durationSec: z.number().positive(),
  /** 生成该素材使用的画质与模型（模型为设置目录中的标识）；模拟引擎的素材为 null */
  resolution: z.enum(VideoClipResolution).nullable().optional(),
  model: VideoClipModelIdSchema.nullable().optional(),
  /** 素材是否带云端模型生成的原生声音 */
  audio: z.boolean(),
  error: z.string().nullable(),
  mediaUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
})
export type VideoClip = z.infer<typeof VideoClipSchema>
export const VideoClipListSchema = z.array(VideoClipSchema)
