/**
 * @file 分镜参考图控制器
 * @description 生成任务下逐镜头分镜参考图（每个镜头首帧最多 1 张、参考图若干，合计最多 3 张）的查询、人工上传（multipart 图片字段 image 与角色字段 role）、提交 AI 生成（异步，客户端轮询列表中的状态）、读取图片（签名跳转或流式返回）与删除（按图片 id）。只做参数接收与结果返回。
 */
import {
  Body,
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
import {
  UpsertVideoShotReferenceRequestSchema,
  type VideoShotReference,
  VideoShotReferenceSchema,
  VIDEO_MAX_IMAGE_BYTES,
} from '@knowframe/shared'
import { MediaDeliveryService } from '../studio/media-delivery.service'
import { ShotReferenceService, type UploadedShotReferenceImage } from './shot-reference.service'

class ShotReferenceDto extends createZodDto(VideoShotReferenceSchema) {}

class UpsertShotReferenceDto extends createZodDto(UpsertVideoShotReferenceRequestSchema) {}

@ApiTags('视频工作室')
@Controller('video-generations/:id/shot-references')
export class ShotReferencesController {
  constructor(
    private readonly shotReferences: ShotReferenceService,
    private readonly mediaDelivery: MediaDeliveryService,
  ) {}

  @Get()
  @ApiOperation({ summary: '逐镜头分镜参考图列表（只返回已有记录的镜头与图片）' })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  list(@Param('id', ParseUUIDPipe) id: string): Promise<VideoShotReference[]> {
    return this.shotReferences.list(id)
  }

  @Post(':shotIndex/image')
  @ApiOperation({
    summary: '上传某个分镜的首帧图或参考图（首帧最多 1 张、合计最多 3 张，超限返回 400）；整段生成不可用，返回 400',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: { type: 'string', format: 'binary', description: '图片（PNG/JPEG/WebP）' },
        role: {
          type: 'string',
          enum: ['first_frame', 'reference'],
          description: 'first_frame 首帧图，reference 参考图',
        },
      },
      required: ['image', 'role'],
    },
  })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: VIDEO_MAX_IMAGE_BYTES } }))
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotIndex', ParseIntPipe) shotIndex: number,
    @Body() body: UpsertShotReferenceDto,
    @UploadedFile() image: UploadedShotReferenceImage | undefined,
  ): Promise<VideoShotReference[]> {
    return this.shotReferences.upload(id, shotIndex, body.role, image)
  }

  @Get(':referenceId/image')
  @ApiOperation({
    summary: '读取某个分镜的一张首帧图或参考图：对象存储可签名时 302 跳转到短期只读链接，否则流式返回',
  })
  @ApiProduces('image/png', 'image/jpeg', 'image/webp')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async image(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('referenceId', ParseUUIDPipe) referenceId: string,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.mediaDelivery.send(res, await this.shotReferences.getImage(id, referenceId), range)
  }

  @Post(':shotIndex/generate')
  @ApiOperation({
    summary: '用图像模型生成某个分镜的首帧图或参考图（异步，轮询列表中的状态）；整段生成不可用，返回 400',
  })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  generate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotIndex', ParseIntPipe) shotIndex: number,
    @Body() body: UpsertShotReferenceDto,
  ): Promise<VideoShotReference[]> {
    return this.shotReferences.submitGenerate(id, shotIndex, body.role)
  }

  @Delete(':referenceId')
  @ApiOperation({ summary: '删除某个分镜的一张首帧图或参考图（同时删除存储中的图片）' })
  @ApiOkResponse({ type: ShotReferenceDto, isArray: true })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('referenceId', ParseUUIDPipe) referenceId: string,
  ): Promise<VideoShotReference[]> {
    return this.shotReferences.remove(id, referenceId)
  }
}