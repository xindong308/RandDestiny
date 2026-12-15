/**
 * @file 模型设置 DTO
 * @description 基于共享 schema 定义模型设置的读取视图、保存请求、连通性测试请求与结果的校验和 OpenAPI 文档。
 */
import { createZodDto } from 'nestjs-zod'
import {
  ModelConnectionTestRequestSchema,
  ModelConnectionTestResultSchema,
  ModelSettingsViewSchema,
  UpdateModelSettingsRequestSchema,
} from '@knowframe/shared'

export class ModelSettingsViewDto extends createZodDto(ModelSettingsViewSchema) {}

export class UpdateModelSettingsRequestDto extends createZodDto(UpdateModelSettingsRequestSchema) {}

export class ModelConnectionTestRequestDto extends createZodDto(ModelConnectionTestRequestSchema) {}

export class ModelConnectionTestResultDto extends createZodDto(ModelConnectionTestResultSchema) {}
