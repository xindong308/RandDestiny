/**
 * @file 角色设定图 schema
 * @description 定义生成任务下角色设定图（每个角色一张外观设定图）的单个版本、按角色分组的当前选用与历史版本、确认状态，以及生成 / 重新生成、上传替换、回选历史版本的请求结构；不暴露存储路径与 Agent 内部文件位置。
 */
import { z } from 'zod'
import { VIDEO_MAX_CHARACTER_NAME } from '../constants/video-drama.constants'
import { PRODUCT_VIEW_MAX_NOTE } from '../constants/video-studio.constants'
import { ProductViewSource, ProductViewStatus } from '../enums/video-product-view.enum'

/** 设定图的一个版本 */
export const ProductViewItemSchema = z.object({
  id: z.uuid(),
  generationId: z.uuid(),
  /** 该版本所属的角色名 */
  characterName: z.string().min(1).max(VIDEO_MAX_CHARACTER_NAME),
  status: z.enum(ProductViewStatus),
  source: z.enum(ProductViewSource),
  /** 生成时附带的修改意见 */
  note: z.string().nullable(),
  /** 生成该图片的 Agent 引擎；人工上传为 null */
  engine: z.string().nullable(),
  error: z.string().nullable(),
  /** 图片地址；未生成成功时为 null */
  imageUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})
export type ProductViewItem = z.infer<typeof ProductViewItemSchema>

/** 一个角色的设定图：当前选用的版本与历史版本 */
export const ProductViewCharacterSchema = z.object({
  characterName: z.string().min(1).max(VIDEO_MAX_CHARACTER_NAME),
  /** 当前选用的版本；还没有时为 null */
  current: ProductViewItemSchema.nullable(),
  /** 全部版本（含当前选用的），按创建时间倒序 */
  history: z.array(ProductViewItemSchema),
  /** 当前选用的版本已经人工确认；换成其他版本后自动退回未确认 */
  confirmed: z.boolean(),
})
export type ProductViewCharacter = z.infer<typeof ProductViewCharacterSchema>

/** 生成任务的角色设定图：按角色分组、全部角色的确认状态与生成进度 */
export const ProductViewSetSchema = z.object({
  generationId: z.uuid(),
  /** 每个需要设定图的角色一组；脚本还没有产出角色时为空数组 */
  characters: z.array(ProductViewCharacterSchema),
  /** 全部角色都已确认；确认后选用变化会自动退回未确认 */
  confirmed: z.boolean(),
  confirmedAt: z.iso.datetime().nullable(),
  /** 生成任务正在排队或执行 */
  running: z.boolean(),
})
export type ProductViewSet = z.infer<typeof ProductViewSetSchema>

/** 生成或重新生成设定图；省略角色时只为还没有设定图的角色生成 */
export const GenerateProductViewsRequestSchema = z.object({
  note: z.string().trim().max(PRODUCT_VIEW_MAX_NOTE).optional(),
  /** 指定要（重新）生成的角色名；已有图的角色只有被指定时才会重新生成 */
  characterNames: z
    .array(z.string().trim().min(1).max(VIDEO_MAX_CHARACTER_NAME))
    .min(1)
    .max(6)
    .optional(),
})
export type GenerateProductViewsRequest = z.infer<typeof GenerateProductViewsRequestSchema>

/** 上传图片替换某个角色的设定图（multipart 表单字段） */
export const UploadProductViewRequestSchema = z.object({
  characterName: z.string().trim().min(1).max(VIDEO_MAX_CHARACTER_NAME),
})
export type UploadProductViewRequest = z.infer<typeof UploadProductViewRequestSchema>

/** 某个设定图版本的路径参数 */
export const ProductViewItemParamSchema = z.object({
  id: z.uuid(),
  viewId: z.uuid(),
})
export type ProductViewItemParam = z.infer<typeof ProductViewItemParamSchema>

/** 切换为历史版本 */
export const SelectProductViewRequestSchema = z.object({
  viewId: z.uuid(),
})
export type SelectProductViewRequest = z.infer<typeof SelectProductViewRequestSchema>
