/**
 * @file 视频 worker 模块
 * @description 注册视频工作室、角色设定图、视频分析、bot 校验与云端视频镜头生成队列的处理器；只被 worker 进程（或开启 API_RUN_WORKERS 的 API 进程）引入。工作室、视频分析与设定图的执行服务、关键帧抽取器与镜头配图补边器只在这里提供（镜头合成器来自 ClipComposeModule），不从 VideoModule 导出；校验提交服务在 API 与 worker 中各自提供实例。发布为人工登记制，不再有发布队列。
 */
import { BullModule } from '@nestjs/bullmq'
import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'
import type { Env } from '@configs/env.config'
import { QueueName } from '@enums/queue.enum'
import { AgentModule } from '@integrations/agent/agent.module'
import { ImageGenModule } from '@integrations/image-gen/image-gen.module'
import { ReviewerModule } from '@integrations/reviewer/reviewer.module'
import { StorageModule } from '@integrations/storage/storage.module'
import { VideoDownloadModule } from '@integrations/video-download/video-download.module'
import { VideoAnalysisJobService } from './analysis/video-analysis-job.service'
import { VideoAnalysisReviewService } from './analysis/video-analysis-review.service'
import { VideoAnalysisProcessor } from './analysis/video-analysis.processor'
import { VideoFrameExtractor } from './analysis/video-frame-extractor'
import { VideoAnalysisEntity } from './entities/video-analysis.entity'
import { VideoGenerationEntity } from './entities/video-generation.entity'
import { VideoClipEntity } from './entities/video-clip.entity'
import { VideoGenModule } from '@integrations/video-gen/video-gen.module'
import { VideoPublicationSnapshotEntity } from './entities/video-publication-snapshot.entity'
import { VideoPublicationEntity } from './entities/video-publication.entity'
import { VideoRenderEntity } from './entities/video-render.entity'
import { ClipComposeModule } from './compose/clip-compose.module'
import { VideoReviewProcessor } from './review/video-review.processor'
import { VideoScriptReviewService } from './studio/video-script-review.service'
import { VideoReviewAssetsService } from './studio/video-review-assets.service'
import { VideoStudioJobService } from './studio/video-studio-job.service'
import { VideoStudioProcessor } from './studio/video-studio.processor'
import { VideoModule } from './video.module'
import { ClipImageFitter } from './clips/clip-image-fitter'
import { VideoClipJobService } from './clips/video-clip-job.service'
import { ImagePadder } from './media/image-padder'
import { VideoClipProcessor } from './clips/video-clip.processor'
import { VideoProductViewEntity } from './entities/video-product-view.entity'
import { VideoReferenceImageEntity } from './entities/video-reference-image.entity'
import { VideoShotReferenceEntity } from './entities/video-shot-reference.entity'
import { ProductViewJobService } from './views/product-view-job.service'
import { ProductViewProcessor } from './views/product-view.processor'
import { ShotReferenceJobService } from './clips/shot-reference-job.service'
import { ShotReferenceProcessor } from './clips/shot-reference.processor'

@Module({
  imports: [
    VideoModule,
    TypeOrmModule.forFeature([
      VideoGenerationEntity,
      VideoClipEntity,
      VideoProductViewEntity,
      VideoReferenceImageEntity,
      VideoShotReferenceEntity,
      VideoRenderEntity,
      VideoAnalysisEntity,
      VideoPublicationEntity,
      VideoPublicationSnapshotEntity,
    ]),
    BullModule.registerQueue(
      { name: QueueName.VIDEO_REVIEW },
      { name: QueueName.VIDEO_STUDIO },
      { name: QueueName.VIDEO_CLIPS },
      { name: QueueName.VIDEO_PRODUCT_VIEWS },
      { name: QueueName.VIDEO_SHOT_REFERENCE },
    ),
    AgentModule,
    ImageGenModule,
    StorageModule,
    VideoGenModule,
    ReviewerModule,
    ClipComposeModule,
    VideoDownloadModule,
  ],
  providers: [
    ProductViewJobService,
    ProductViewProcessor,
    ShotReferenceJobService,
    ShotReferenceProcessor,
    ClipImageFitter,
    VideoClipJobService,
    VideoClipProcessor,
    VideoStudioJobService,
    VideoStudioProcessor,
    VideoScriptReviewService,
    VideoReviewAssetsService,
    VideoAnalysisReviewService,
    VideoAnalysisJobService,
    VideoAnalysisProcessor,
    VideoReviewProcessor,
    {
      provide: VideoFrameExtractor,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): VideoFrameExtractor =>
        new VideoFrameExtractor({
          ffmpegPath: config.get('FFMPEG_PATH', { infer: true }),
          ffprobePath: config.get('FFPROBE_PATH', { infer: true }),
        }),
    },
    {
      provide: ImagePadder,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ImagePadder =>
        new ImagePadder({ ffmpegPath: config.get('FFMPEG_PATH', { infer: true }) }),
    },
  ],
})
export class VideoWorkerModule {}
