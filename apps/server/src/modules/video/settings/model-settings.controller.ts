/**
 * @file 模型设置控制器
 * @description 提供模型设置的读取、保存与连通性测试接口；只做参数接收与结果返回，掩码、版本校验与生效失效由 ModelSettingsService 处理。
 */
import { Body, Controller, Get, Post, Put } from '@nestjs/common'
import { ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import type { ModelConnectionTestResult, ModelSettingsView } from '@knowframe/shared'
import {
  ModelConnectionTestRequestDto,
  ModelConnectionTestResultDto,
  ModelSettingsViewDto,
  UpdateModelSettingsRequestDto,
} from '../dto/model-settings.dto'
import { ModelSettingsService } from './model-settings.service'

@ApiTags('模型设置')
@Controller('model-settings')
export class ModelSettingsController {
  constructor(private readonly settings: ModelSettingsService) {}

  @Get()
  @ApiOperation({
    summary:
      '读取模型设置：各环节引擎、自定义大模型（密钥只返回掩码）与镜头模型目录，以及每一项的实际来源',
  })
  @ApiOkResponse({ type: ModelSettingsViewDto })
  get(): Promise<ModelSettingsView> {
    return this.settings.get()
  }

  @Put()
  @ApiOperation({
    summary:
      '保存模型设置；version 与当前不一致返回 409，apiKey 留空沿用原值，clearApiKey 为 true 时清空',
  })
  @ApiBody({ type: UpdateModelSettingsRequestDto })
  @ApiOkResponse({ type: ModelSettingsViewDto })
  save(@Body() body: UpdateModelSettingsRequestDto): Promise<ModelSettingsView> {
    return this.settings.save(body)
  }

  @Post('test')
  @ApiOperation({
    summary:
      '用请求体中的值探测连通性（自定义模型 /models、Mastra /health、ComfyUI /queue），8 秒超时，不读写已保存的配置',
  })
  @ApiBody({ type: ModelConnectionTestRequestDto })
  @ApiOkResponse({ type: ModelConnectionTestResultDto })
  test(@Body() body: ModelConnectionTestRequestDto): Promise<ModelConnectionTestResult> {
    return this.settings.testConnection(body)
  }
}
