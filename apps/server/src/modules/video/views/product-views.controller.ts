/**
 * @file 角色设定图控制器
 * @description 生成任务下角色设定图（每个剧情角色一张外观设定图）的查询、生成 / 重新生成（异步，为全部角色各生成一张，客户端轮询 running）、人工上传替换（multipart，指定角色）、切换历史版本、人工确认与读取图片（签名跳转或流式返回）。只做参数接收与结果返回。
 */
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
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
import { type ProductViewSet, VIDEO_MAX_IMAGE_BYTES } from '@knowframe/shared'
import { IdParamDto } from '@dtos/id-param.dto'
import {
  GenerateProductViewsRequestDto,
  ProductViewItemParamDto,
  ProductViewSetDto,
  SelectProductViewRequestDto,
} from '../dto/video-product-view.dto'
import { MediaDeliveryService } from '../studio/media-delivery.service'
import { ProductViewService, type UploadedViewImage } from './product-view.service'

@ApiTags('视频工作室')
@Controller('video-generations/:id/product-views')
export class ProductViewsController {
  constructor(
    private readonly productViews: ProductViewService,
    private readonly mediaDelivery: MediaDeliveryService,
  ) {}

  @ApiOperation({ summary: '角色设定图：按角色分组的当前选用版本、历史版本、确认状态与是否生成中' })
  @ApiOkResponse({ type: ProductViewSetDto })
  @Get()
  get(@Param() params: IdParamDto): Promise<ProductViewSet> {
    return this.productViews.getSet(params.id)
  }

  @ApiOperation({
    summary:
      '生成或重新生成角色设定图（为全部角色各生成一张，可附修改意见，在当前选用的版本上调整）；轮询直到 running=false，生成中返回 409',
  })
  @ApiAcceptedResponse({ type: ProductViewSetDto })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post()
  generate(
    @Param() params: IdParamDto,
    @Body() body: GenerateProductViewsRequestDto,
  ): Promise<ProductViewSet> {
    return this.productViews.generate(params.id, body)
  }

  @ApiOperation({
    summary: '确认全部角色的当前选用设定图；确认后才能生成视频，缺少角色设定图或生成中返回 409',
  })
  @ApiOkResponse({ type: ProductViewSetDto })
  @HttpCode(HttpStatus.OK)
  @Post('confirmation')
  confirm(@Param() params: IdParamDto): Promise<ProductViewSet> {
    return this.productViews.confirm(params.id)
  }

  @ApiOperation({
    summary: '读取一个设定图版本：对象存储可签名时 302 跳转到短期只读链接，否则流式返回',
  })
  @ApiProduces('image/png', 'image/jpeg', 'image/webp')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @Get('items/:viewId/image')
  async image(
    @Param() params: ProductViewItemParamDto,
    @Headers('range') rangeHeader: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.mediaDelivery.send(
      res,
      await this.productViews.getImage(params.id, params.viewId),
      rangeHeader,
    )
  }

  @ApiOperation({ summary: '上传图片替换某个角色的设定图并立即选用；生成中返回 409' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        characterName: { type: 'string', description: '要替换设定图的角色名' },
        image: { type: 'string', format: 'binary', description: '图片（PNG/JPEG/WebP）' },
      },
      required: ['characterName', 'image'],
    },
  })
  @ApiOkResponse({ type: ProductViewSetDto })
  @Put()
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: VIDEO_MAX_IMAGE_BYTES } }))
  upload(
    @Param() params: IdParamDto,
    @UploadedFile() image: UploadedViewImage | undefined,
    @Body('characterName') characterName: string | undefined,
  ): Promise<ProductViewSet> {
    return this.productViews.upload(params.id, image, characterName?.trim() ?? '')
  }

  @ApiOperation({
    summary: '切换为一个已生成成功的历史版本（按该版本所属角色选用）；生成中返回 409',
  })
  @ApiOkResponse({ type: ProductViewSetDto })
  @HttpCode(HttpStatus.OK)
  @Put('selection')
  select(
    @Param() params: IdParamDto,
    @Body() body: SelectProductViewRequestDto,
  ): Promise<ProductViewSet> {
    return this.productViews.select(params.id, body.viewId)
  }
}
