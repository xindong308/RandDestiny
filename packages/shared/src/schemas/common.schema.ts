/**
 * @file 通用 schema
 * @description 定义分页参数、分页结果、统一成功/错误响应等跨业务域的数据结构，以及 Hashtag 规范化助手。
 */
import { z } from 'zod'

/**
 * 规范化 Hashtag：去掉首尾空白与开头的 #（含全角＃），返回 `#` + 正文，保留原语言与大小写；
 * 正文为空、含空白或含 # 时返回 null。
 */
export function normalizeHashtag(raw: string): string | null {
  const body = raw.trim().replace(/^[#＃\s]+/, '')
  if (body.length === 0 || /[\s#＃]/.test(body)) return null
  return `#${body}`
}

/** 单个 Hashtag 正文的最大长度 */
const HASHTAG_MAX_LENGTH = 100

/** Hashtag 列表：逐个规范化为 `#正文`，忽略大小写去重后再检查数量上限 */
export const hashtagList = (max: number) =>
  z.array(z.string()).transform((values, ctx) => {
    const seen = new Set<string>()
    const result: string[] = []
    values.forEach((raw, index) => {
      const tag = normalizeHashtag(raw)
      if (tag === null || tag.length > HASHTAG_MAX_LENGTH) {
        ctx.addIssue({ code: 'custom', message: `无效的 Hashtag：${raw}`, path: [index] })
        return
      }
      const key = tag.toLowerCase()
      if (seen.has(key)) return
      seen.add(key)
      result.push(tag)
    })
    if (result.length > max) {
      ctx.addIssue({ code: 'custom', message: `Hashtag 最多 ${max} 个` })
    }
    return result
  })

/** 成功响应的 code 值 */
export const SUCCESS_CODE = 200

/** 分页查询参数，query 中的字符串会被转换为数字 */
export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>

/** 构造分页结果 schema */
export const pageResultSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
  })
export type PageResult<T> = {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** uuid 路径参数 */
export const IdParamSchema = z.object({ id: z.uuid() })

/** 统一成功响应 */
export type ApiSuccessResponse<T> = {
  code: typeof SUCCESS_CODE
  msg: string
  data: T
  requestId: string
}

/** 统一错误响应 */
export const ApiErrorResponseSchema = z.object({
  /** HTTP 状态码 */
  code: z.number().int(),
  /** 稳定的业务错误码，见 ErrorCode */
  errorCode: z.string(),
  msg: z.string(),
  data: z.null(),
  details: z.unknown().optional(),
  requestId: z.string(),
  timestamp: z.iso.datetime(),
  path: z.string(),
})
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>
