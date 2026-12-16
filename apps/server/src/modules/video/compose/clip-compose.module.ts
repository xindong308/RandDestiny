/**
 * @file 镜头合成模块
 * @description 以 CLIP_COMPOSER 导出 FFmpeg 镜头合成器（FFMPEG_PATH、FFPROBE_PATH、VIDEO_FONT_FILE）；构造合成器不执行任何命令，API 进程引入它只为展示合成引擎，真正合成只在 worker 中发生。mock 合成器只用于单元测试，不再由环境变量选择。
 */
import { Logger, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Env } from '@configs/env.config'
import { CLIP_COMPOSER, type ClipComposer } from './clip-composer'
import { FfmpegClipComposer } from './ffmpeg-clip-composer'

export function createClipComposer(config: ConfigService<Env, true>): ClipComposer {
  return new FfmpegClipComposer({
    ffmpegPath: config.get('FFMPEG_PATH', { infer: true }),
    ffprobePath: config.get('FFPROBE_PATH', { infer: true }),
    fontFile: config.get('VIDEO_FONT_FILE', { infer: true }),
  })
}

@Module({
  providers: [
    {
      provide: CLIP_COMPOSER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ClipComposer => {
        const composer = createClipComposer(config)
        new Logger(ClipComposeModule.name).log({
          msg: '已选择镜头合成器',
          engine: composer.engine.id,
          label: composer.engine.label,
        })
        return composer
      },
    },
  ],
  exports: [CLIP_COMPOSER],
})
export class ClipComposeModule {}
