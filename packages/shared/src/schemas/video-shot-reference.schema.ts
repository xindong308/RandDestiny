/**
 * @file 分镜参考图 schema
 * @description 定义生成任务下逐镜头分镜参考图（每个镜头首帧最多 1 张、参考图若干，合计最多 3 张）的单个版本、列表结构、上传/生成表单字段与图片路径参数；不暴露存储路径与 Agent 内部文件位置。
 */
import { z } from 'zod'
import { ShotReferenceRole, ShotReferenceSource, ShotReferenceStatus } from '../enums/shot-reference.enum'

/** 一个镜头的分镜参考图（首帧或参考图） */
export const VideoShotReferenceSchema = z.object({
  id: z.uuid(),
  generationId: z.uuid(),
  /** 镜头序号，0 起；整段生成不分镜，不提供分镜参考图 */
  shotIndex: z.number().int().min(0),
  /** 首帧（每镜头最多 1 张）或参考图（每镜头若干） */
  role: z.enum(ShotReferenceRole),
  source: z.enum(ShotReferenceSource),
  status: z.enum(ShotReferenceStatus),
  /** 图片地址；未生成成功或还没有参考图时为 null */
  mediaUrl: z.string().nullable(),
  error: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})
export type VideoShotReference = z.infer<typeof VideoShotReferenceSchema>

/** 生成任务的逐镜头分镜参考图列表；未生成参考图的镜头不返回记录 */
export const VideoShotReferenceListSchema = z.array(VideoShotReferenceSchema)
export type VideoShotReferenceList = z.infer<typeof VideoShotReferenceListSchema>

/** 上传图片或提交 AI 生成的表单字段（图片作为文件字段 image 上传） */
export const UpsertVideoShotReferenceRequestSchema = z.object({
  role: z.enum(ShotReferenceRole),
})
export type UpsertVideoShotReferenceRequest = z.infer<
  typeof UpsertVideoShotReferenceRequestSchema
>

/** 读取或删除一张分镜参考图的路径参数 */
export const VideoShotReferenceParamSchema = z.object({
  id: z.uuid(),
  referenceId: z.uuid(),
})
export type VideoShotReferenceParam = z.infer<typeof VideoShotReferenceParamSchema>