/**
 * @file 模型设置控制器
 * @description 提供模型设置的读取、保存、按模型条目的连通性测试与可用模型列表拉取接口；只做参数接收与结果返回，掩码、版本校验与生效失效由 ModelSettingsService 处理。
 */
import { Body, Controller, Get, Post, Put } from '@nestjs/common'
import { ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import type {
  ModelConnectionTestResult,
  ModelListResult,
  ModelSettingsView,
} from '@knowframe/shared'
import {
  ModelConnectionTestRequestDto,
  ModelConnectionTestResultDto,
  ModelListRequestDto,
  ModelListResultDto,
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
    summary: '读取模型设置：逐模型条目（密钥只返回掩码）与各环节默认模型',
  })
  @ApiOkResponse({ type: ModelSettingsViewDto })
  get(): Promise<ModelSettingsView> {
    return this.settings.get()
  }

  @Put()
  @ApiOperation({
    summary:
      '保存模型设置；version 与当前不一致返回 409，条目密钥留空沿用原值，条目缺密钥返回 400',
  })
  @ApiBody({ type: UpdateModelSettingsRequestDto })
  @ApiOkResponse({ type: ModelSettingsViewDto })
  save(@Body() body: UpdateModelSettingsRequestDto): Promise<ModelSettingsView> {
    return this.settings.save(body)
  }

  @Post('test')
  @ApiOperation({
    summary:
      '按模型条目的 API 格式与请求地址探测连通性（OpenAI 系探 /models、DashScope 视频探任务接口），8 秒超时，不读写已保存的配置',
  })
  @ApiBody({ type: ModelConnectionTestRequestDto })
  @ApiOkResponse({ type: ModelConnectionTestResultDto })
  test(@Body() body: ModelConnectionTestRequestDto): Promise<ModelConnectionTestResult> {
    return this.settings.testConnection(body)
  }

  @Post('available-models')
  @ApiOperation({
    summary: '按请求地址与密钥拉取厂商可用模型列表；失败返回空列表与原因，不写库',
  })
  @ApiBody({ type: ModelListRequestDto })
  @ApiOkResponse({ type: ModelListResultDto })
  availableModels(@Body() body: ModelListRequestDto): Promise<ModelListResult> {
    return this.settings.availableModels(body)
  }
}
