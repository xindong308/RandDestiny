/**
 * @file 视频生成能力模块
 * @description 导出 DashScope 视频适配器；厂商连接、远端模型与密钥在每次调用时从 MODEL_RUNTIME 读取，超时与大小限制来自环境变量，mock 适配器只用于单元测试。
 */
import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Env } from '@configs/env.config'
import { MODEL_RUNTIME, type ModelRuntime } from '../model-runtime.port'
import { VIDEO_GEN_PORT, type VideoGenPort } from './video-gen.port'
import { DashScopeVideoAdapter } from './adapters/dashscope-video.adapter'

@Module({
  providers: [
    {
      provide: VIDEO_GEN_PORT,
      inject: [MODEL_RUNTIME, ConfigService],
      useFactory: (runtime: ModelRuntime, config: ConfigService<Env, true>): VideoGenPort =>
        new DashScopeVideoAdapter({
          runtime,
          requestTimeoutMs: config.get('VIDEO_GEN_REQUEST_TIMEOUT_MS', { infer: true }),
          pollIntervalMs: config.get('VIDEO_GEN_POLL_INTERVAL_MS', { infer: true }),
          maxVideoBytes: config.get('VIDEO_GEN_MAX_BYTES', { infer: true }),
        }),
    },
  ],
  exports: [VIDEO_GEN_PORT],
})
export class VideoGenModule {}
