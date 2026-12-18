/**
 * @file 分镜参考图控制器
 * @description 生成任务下逐镜头分镜参考图（每个镜头一张参考图/首帧，合一）的查询、人工上传（multipart 图片字段 image）、读取图片（签名跳转或流式返回）、删除与提交 AI 生成（异步，客户端轮询列表中的状态）。只做参数接收与结果返回。
 */
import {
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import {
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger'
import { createZodDto } from 'nestjs-zod'
import type { Response } from 'express'
import { type VideoShotReference, VideoShotReferenceSchema, VIDEO_MAX_IMAGE_BYTES } from '@knowframe/shared'
import { MediaDeliveryService } from '../studio/media-delivery.service'
import { ShotReferenceService, type UploadedShotReferenceImage } from './shot-reference.service'

class ShotReferenceDto extends createZodDto(VideoShotReferenceSchema) {}

@ApiTags('视频工作室')
@Controller('video-generations/:id/shot-references')
export class ShotReferencesController {
  constructor(
    private readonly shotReferences: ShotReferenceService,
    private readonly mediaDelivery: MediaDeliveryService,
  ) {}

  @Get()
  @ApiOperation({ summary: '逐镜头分镜参考图列表（只返回已有记录的镜头）' })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  list(@Param('id', ParseUUIDPipe) id: string): Promise<VideoShotReference[]> {
    return this.shotReferences.list(id)
  }

  @Post(':shotIndex/image')
  @ApiOperation({ summary: '上传某个镜头的分镜参考图（覆盖同一镜头的已有记录）；整段生成不可用，返回 400' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: { type: 'string', format: 'binary', description: '图片（PNG/JPEG/WebP）' },
      },
      required: ['image'],
    },
  })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: VIDEO_MAX_IMAGE_BYTES } }))
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotIndex', ParseIntPipe) shotIndex: number,
    @UploadedFile() image: UploadedShotReferenceImage | undefined,
  ): Promise<VideoShotReference[]> {
    return this.shotReferences.upload(id, shotIndex, image)
  }

  @Get(':shotIndex/image')
  @ApiOperation({
    summary: '读取某个镜头的分镜参考图：对象存储可签名时 302 跳转到短期只读链接，否则流式返回',
  })
  @ApiProduces('image/png', 'image/jpeg', 'image/webp')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async image(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotIndex', ParseIntPipe) shotIndex: number,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.mediaDelivery.send(res, await this.shotReferences.getImage(id, shotIndex), range)
  }

  @Post(':shotIndex/generate')
  @ApiOperation({
    summary: '用图像模型生成某个镜头的分镜参考图（异步，轮询列表中的状态）；整段生成不可用，返回 400',
  })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  generate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotIndex', ParseIntPipe) shotIndex: number,
  ): Promise<VideoShotReference[]> {
    return this.shotReferences.submitGenerate(id, shotIndex)
  }

  @Delete(':shotIndex')
  @ApiOperation({ summary: '删除某个镜头的分镜参考图（同时删除存储中的图片）' })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotIndex', ParseIntPipe) shotIndex: number,
  ): Promise<VideoShotReference[]> {
    return this.shotReferences.remove(id, shotIndex)
  }
}