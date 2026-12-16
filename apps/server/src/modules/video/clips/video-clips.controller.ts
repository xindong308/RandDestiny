/**
 * @file 镜头素材控制器
 * @description 返回指定生成任务的素材进度与媒体（签名跳转或 Range 流式返回），并提供人工确认厂商侧未生成（把提交结果未知的素材标记失败）的处置入口；生成仍走已有渲染接口的显式生成选项。
 */
import { Controller, Get, Headers, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger'
import { createZodDto } from 'nestjs-zod'
import type { Response } from 'express'
import { VideoClipSchema, type VideoClip } from '@knowframe/shared'
import { MediaDeliveryService } from '../studio/media-delivery.service'
import { VideoClipService } from './video-clip.service'

class VideoClipDto extends createZodDto(VideoClipSchema) {}

@ApiTags('视频工作室')
@Controller('video-generations/:id/clips')
export class VideoClipsController {
  constructor(
    private readonly clips: VideoClipService,
    private readonly mediaDelivery: MediaDeliveryService,
  ) {}

  @Get()
  @ApiOperation({ summary: '镜头生成进度与历史素材，最多返回最近 200 条' })
  @ApiOkResponse({ type: VideoClipDto, isArray: true })
  list(@Param('id', ParseUUIDPipe) id: string): Promise<VideoClip[]> {
    return this.clips.list(id)
  }

  @Post(':clipId/abandon')
  @ApiOperation({
    summary:
      '确认厂商侧未生成：把提交结果未知（或提交超时卡在提交中）的素材标记为失败并说明原因，返回最新素材列表',
  })
  @ApiOkResponse({ type: VideoClipDto, isArray: true })
  abandon(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clipId', ParseUUIDPipe) clipId: string,
  ): Promise<VideoClip[]> {
    return this.clips.abandon(id, clipId)
  }

  @Get(':clipId/media')
  @ApiOperation({
    summary:
      '读取已保存的镜头素材：对象存储可签名时 302 跳转到短期只读链接，否则流式返回并支持 Range',
  })
  @ApiProduces('video/mp4')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async media(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clipId', ParseUUIDPipe) clipId: string,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    await this.mediaDelivery.send(response, await this.clips.media(id, clipId), range)
  }
}
