/**
 * @file 视频发布 DTO
 * @description 基于共享 schema 生成发布登记接口（登记发布、列表与汇总查询、详情、趋势、人工填报数据）的请求与响应 DTO，用于参数校验与 OpenAPI 文档。
 */
import { createZodDto } from 'nestjs-zod'
import {
  pageResultSchema,
  RegisterVideoPublicationRequestSchema,
  UpdateVideoPublicationMetricsRequestSchema,
  VideoPublicationListQuerySchema,
  VideoPublicationSchema,
  VideoPublicationStatsQuerySchema,
  VideoPublicationStatsSchema,
  VideoPublicationTrendSchema,
} from '@knowframe/shared'

export class RegisterVideoPublicationRequestDto extends createZodDto(
  RegisterVideoPublicationRequestSchema,
) {}

export class UpdateVideoPublicationMetricsRequestDto extends createZodDto(
  UpdateVideoPublicationMetricsRequestSchema,
) {}

export class VideoPublicationListQueryDto extends createZodDto(VideoPublicationListQuerySchema) {}

export class VideoPublicationStatsQueryDto extends createZodDto(VideoPublicationStatsQuerySchema) {}

export class VideoPublicationDto extends createZodDto(VideoPublicationSchema) {}

export class VideoPublicationPageDto extends createZodDto(
  pageResultSchema(VideoPublicationSchema),
) {}

export class VideoPublicationStatsDto extends createZodDto(VideoPublicationStatsSchema) {}

export class VideoPublicationTrendDto extends createZodDto(VideoPublicationTrendSchema) {}
