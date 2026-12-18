/**
 * @file 分镜参考图 schema
 * @description 定义生成任务下逐镜头分镜参考图（每个镜头一张参考图/首帧，合一）的单个版本与列表结构；不暴露存储路径与 Agent 内部文件位置。
 */
import { z } from 'zod'
import { ShotReferenceSource, ShotReferenceStatus } from '../enums/shot-reference.enum'

/** 一个镜头的分镜参考图 */
export const VideoShotReferenceSchema = z.object({
  id: z.uuid(),
  generationId: z.uuid(),
  /** 镜头序号，0 起；整段生成不分镜，不提供分镜参考图 */
  shotIndex: z.number().int().min(0),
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