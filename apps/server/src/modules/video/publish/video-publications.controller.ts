/**
 * @file 视频发布控制器
 * @description 成片发布为人工登记制：登记发布（同一成片同一投放位置一条记录，重复登记返回 409）、发布记录列表（筛选与按播放 / 互动率排序）、数据汇总、详情、单条数据趋势与人工填报平台数据。只做参数接收与结果返回。
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import type {
  PageResult,
  VideoPublication,
  VideoPublicationStats,
  VideoPublicationTrend,
} from '@knowframe/shared'
import { IdParamDto } from '@dtos/id-param.dto'
import {
  RegisterVideoPublicationRequestDto,
  UpdateVideoPublicationMetricsRequestDto,
  VideoPublicationDto,
  VideoPublicationListQueryDto,
  VideoPublicationPageDto,
  VideoPublicationStatsDto,
  VideoPublicationStatsQueryDto,
  VideoPublicationTrendDto,
} from '../dto/video-publication.dto'
import { VideoPublicationService } from './video-publication.service'

@ApiTags('视频发布')
@Controller('video-publications')
export class VideoPublicationsController {
  constructor(private readonly publicationService: VideoPublicationService) {}

  @ApiOperation({
    summary: '发布记录列表，可按平台、投放位置、成片筛选，按最近登记、播放或互动率排序',
  })
  @ApiOkResponse({ type: VideoPublicationPageDto })
  @Get()
  list(@Query() query: VideoPublicationListQueryDto): Promise<PageResult<VideoPublication>> {
    return this.publicationService.list(query)
  }

  @ApiOperation({
    summary: '发布数据汇总（按与列表相同的筛选条件），数据只统计填报过的记录',
  })
  @ApiOkResponse({ type: VideoPublicationStatsDto })
  @Get('stats')
  stats(@Query() query: VideoPublicationStatsQueryDto): Promise<VideoPublicationStats> {
    return this.publicationService.stats(query)
  }

  @ApiOperation({
    summary:
      '登记一次发布：用户把成片手动发布到平台后，按投放位置登记平台视频链接与发布时间；同一成片在同一投放位置重复登记返回 409',
  })
  @ApiOkResponse({ type: VideoPublicationDto })
  @HttpCode(HttpStatus.OK)
  @Post()
  register(@Body() body: RegisterVideoPublicationRequestDto): Promise<VideoPublication> {
    return this.publicationService.register(body)
  }

  @ApiOperation({ summary: '发布登记详情' })
  @ApiOkResponse({ type: VideoPublicationDto })
  @Get(':id')
  get(@Param() params: IdParamDto): Promise<VideoPublication> {
    return this.publicationService.get(params.id)
  }

  @ApiOperation({ summary: '单条发布的数据趋势：每次填报一个点，按时间正序，最多返回最近 200 个' })
  @ApiOkResponse({ type: VideoPublicationTrendDto })
  @Get(':id/trend')
  trend(@Param() params: IdParamDto): Promise<VideoPublicationTrend> {
    return this.publicationService.trend(params.id)
  }

  @ApiOperation({ summary: '人工填报一条发布记录的平台数据（播放、互动等），写入数据趋势快照' })
  @ApiOkResponse({ type: VideoPublicationDto })
  @HttpCode(HttpStatus.OK)
  @Patch(':id/metrics')
  updateMetrics(
    @Param() params: IdParamDto,
    @Body() body: UpdateVideoPublicationMetricsRequestDto,
  ): Promise<VideoPublication> {
    return this.publicationService.updateMetrics(params.id, body)
  }
}
