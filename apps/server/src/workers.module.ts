/**
 * @file 队列消费模块
 * @description 汇总所有队列处理器；worker 进程必定引入，API 进程在 API_RUN_WORKERS 开启时引入。
 */
import { Module } from '@nestjs/common'
import { VideoWorkerModule } from '@modules/video/video-worker.module'

@Module({
  imports: [VideoWorkerModule],
})
export class WorkersModule {}
