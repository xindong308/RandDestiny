/**
 * @file 视频生成任务控制器
 * @description 接收脚本、剧本或运镜定向优化、生成前审核、镜头与剪辑请求，异步任务通过详情轮询。
 */
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger'
import type { Response } from 'express'
import {
  OutputLanguage,
  type PageResult,
  VIDEO_MAX_IMAGE_BYTES,
  VIDEO_MAX_DRAMA_CONFLICT,
  VIDEO_MAX_STYLE,
  VIDEO_MAX_USER_SCRIPT,
  VideoAspectRatio,
  DramaGenreId,
  DramaMood,
  DramaNarrativePerson,
  DramaPace,
  DramaEndingCtaId,
  type VideoGeneration,
} from '@knowframe/shared'
import { IdParamDto } from '@dtos/id-param.dto'
import {
  ComposeVideoRequestDto,
  CreateVideoGenerationRequestDto,
  RegenerateVideoScriptRequestDto,
  ProductionReviewRequestDto,
  RenderVideoRequestDto,
  UpdateVideoPublishCopyRequestDto,
  VideoGenerationDto,
  VideoGenerationPageDto,
  VideoRevisionRequestDto,
  VideoStudioPageQueryDto,
} from '../dto/video-studio.dto'
import { MediaDeliveryService } from './media-delivery.service'
import { type UploadedImage, VideoGenerationService } from './video-generation.service'

@ApiTags('视频工作室')
@Controller('video-generations')
export class VideoGenerationsController {
  constructor(
    private readonly generationService: VideoGenerationService,
    private readonly mediaDelivery: MediaDeliveryService,
  ) {}

  @ApiOperation({ summary: '生成任务列表，按创建时间倒序' })
  @ApiOkResponse({ type: VideoGenerationPageDto })
  @Get()
  list(@Query() query: VideoStudioPageQueryDto): Promise<PageResult<VideoGeneration>> {
    return this.generationService.list(query)
  }

  @ApiOperation({
    summary: '新建生成任务：提交素材后异步编写脚本，轮询任务直到 status=scripted 或 failed',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: '参考图片（PNG/JPEG/WebP），作为首帧',
        },
        inputText: {
          type: 'string',
          description: '创作想法或故事梗概（与剧本、参考图片至少提供一项）',
        },
        userScript: {
          type: 'string',
          maxLength: VIDEO_MAX_USER_SCRIPT,
          description:
            '用户自备的完整剧本：提供后只按剧本拆分镜，不改动剧情、台词与人物；与创作想法、参考图片至少提供一项',
        },
        durationSec: { type: 'integer', description: '视频时长（秒），默认 180' },
        aspectRatio: {
          type: 'string',
          enum: Object.values(VideoAspectRatio),
          description: '画幅，必选（横屏或竖屏）',
        },
        outputLanguage: { type: 'string', enum: Object.values(OutputLanguage) },
        visualStyle: {
          type: 'string',
          maxLength: VIDEO_MAX_STYLE,
          description: '画面风格：VIDEO_VISUAL_STYLE_PRESETS 中的预设名称或手动填写；不填不指定',
        },
        clipAudio: {
          type: 'boolean',
          default: false,
          description: '镜头是否生成原生环境声与动作声（无旁白与配乐）；生成视频时还可切换',
        },
        captionsEnabled: {
          type: 'boolean',
          default: true,
          description:
            '成片是否烧录分镜字幕（multipart 传 true/false 字符串）；关闭时脚本仍写字幕文字供审核参考，生成视频时还可切换',
        },
        genreId: {
          type: 'string',
          enum: Object.values(DramaGenreId),
          description: '短剧题材；传入后按题材节拍与结尾引导写剧本，下列短剧选项未填时取题材默认值',
        },
        mood: {
          type: 'string',
          enum: Object.values(DramaMood),
          description: '情绪基调（仅短剧题材）',
        },
        narrativePerson: {
          type: 'string',
          enum: Object.values(DramaNarrativePerson),
          description: '叙事人称（仅短剧题材）',
        },
        pace: { type: 'string', enum: Object.values(DramaPace), description: '节奏（仅短剧题材）' },
        coreConflict: {
          type: 'string',
          maxLength: VIDEO_MAX_DRAMA_CONFLICT,
          description: '一句话核心冲突（仅短剧题材）；不填时由 Agent 按题材自拟',
        },
        ctaId: {
          type: 'string',
          enum: Object.values(DramaEndingCtaId),
          description: '结尾引导（仅短剧题材）；不填取题材默认',
        },
      },
    },
  })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post()
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: VIDEO_MAX_IMAGE_BYTES } }))
  create(
    @Body() body: CreateVideoGenerationRequestDto,
    @UploadedFile() image: UploadedImage | undefined,
  ): Promise<VideoGeneration> {
    return this.generationService.create(body, image)
  }

  @ApiOperation({ summary: '生成任务详情（含是否执行中、是否中断）' })
  @ApiOkResponse({ type: VideoGenerationDto })
  @Get(':id')
  get(@Param() params: IdParamDto): Promise<VideoGeneration> {
    return this.generationService.get(params.id)
  }

  @ApiOperation({ summary: '重新生成脚本，可附修改意见；任务执行中时返回 409' })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post(':id/script')
  regenerateScript(
    @Param() params: IdParamDto,
    @Body() body: RegenerateVideoScriptRequestDto,
  ): Promise<VideoGeneration> {
    return this.generationService.regenerateScript(params.id, body)
  }

  @ApiOperation({ summary: '按审核建议单独优化剧本或运镜，保留时间轴和历史成片，不生成视频' })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post(':id/revisions')
  revise(
    @Param() params: IdParamDto,
    @Body() body: VideoRevisionRequestDto,
  ): Promise<VideoGeneration> {
    return this.generationService.revise(params.id, body)
  }

  @ApiOperation({ summary: '审核完成后生成镜头素材，内容与审核版本不一致时返回 409' })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post(':id/clip-runs')
  generateClips(
    @Param() params: IdParamDto,
    @Body() body: RenderVideoRequestDto,
  ): Promise<VideoGeneration> {
    return this.generationService.render(params.id, body, true)
  }

  @ApiOperation({ summary: '保存当前分镜与生成设置，提交素材、剧本和运镜审核，不生成镜头' })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post(':id/production-reviews')
  reviewProduction(
    @Param() params: IdParamDto,
    @Body() body: ProductionReviewRequestDto,
  ): Promise<VideoGeneration> {
    return this.generationService.reviewProduction(params.id, body)
  }

  @ApiOperation({ summary: '使用已有镜头合成成片，不提交镜头生成' })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post(':id/compositions')
  compose(
    @Param() params: IdParamDto,
    @Body() body: ComposeVideoRequestDto,
  ): Promise<VideoGeneration> {
    return this.generationService.compose(params.id, body)
  }

  @ApiOperation({
    summary: '按已完成生成前审核的内容提交渲染，未审核或内容变更时返回 409',
  })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post(':id/render')
  render(
    @Param() params: IdParamDto,
    @Body() body: RenderVideoRequestDto,
  ): Promise<VideoGeneration> {
    return this.generationService.render(params.id, body)
  }

  @ApiOperation({
    summary: '重新提交脚本初审，没有脚本、任务执行中或审核中时返回 409',
  })
  @ApiAcceptedResponse({ type: VideoGenerationDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post(':id/script-reviews')
  reviewScript(@Param() params: IdParamDto): Promise<VideoGeneration> {
    return this.generationService.requestScriptReview(params.id)
  }

  @ApiOperation({
    summary: '修改发布文案与推荐 Hashtag；不影响脚本与成片，没有脚本或正在写新脚本时返回 409',
  })
  @ApiOkResponse({ type: VideoGenerationDto })
  @Patch(':id/publish-copy')
  updatePublishCopy(
    @Param() params: IdParamDto,
    @Body() body: UpdateVideoPublishCopyRequestDto,
  ): Promise<VideoGeneration> {
    return this.generationService.updatePublishCopy(params.id, body)
  }

  @ApiOperation({
    summary: '读取生成任务的参考图片：对象存储可签名时 302 跳转到短期只读链接，否则流式返回',
  })
  @ApiProduces('image/png', 'image/jpeg', 'image/webp')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @Get(':id/image')
  async image(
    @Param() params: IdParamDto,
    @Headers('range') rangeHeader: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.mediaDelivery.send(
      res,
      await this.generationService.getImage(params.id),
      rangeHeader,
    )
  }
}
