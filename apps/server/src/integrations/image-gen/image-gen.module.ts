/**
 * @file 图像生成能力模块
 * @description 导出云端图像模型适配器；模型、厂商连接与密钥在每次调用时从 MODEL_RUNTIME 读取，mock 适配器只用于单元测试。
 */
import { Module } from '@nestjs/common'
import { MODEL_RUNTIME, type ModelRuntime } from '../model-runtime.port'
import { CloudImageGenAdapter } from './adapters/cloud-image.adapter'
import { IMAGE_GEN_PORT, type ImageGenPort } from './image-gen.port'

@Module({
  providers: [
    {
      provide: IMAGE_GEN_PORT,
      inject: [MODEL_RUNTIME],
      useFactory: (runtime: ModelRuntime): ImageGenPort => new CloudImageGenAdapter({ runtime }),
    },
  ],
  exports: [IMAGE_GEN_PORT],
})
export class ImageGenModule {}
