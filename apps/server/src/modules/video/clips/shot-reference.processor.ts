/**
 * @file 分镜参考图队列处理器
 * @description 消费 video-shot-reference 队列（单并发，避免多个本机图像生成同时争抢资源）；不可重试的外部错误转为 UnrecoverableError。只在 worker 中注册。
 */
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { type Job, UnrecoverableError } from 'bullmq'
import { JobName, QueueName } from '@enums/queue.enum'
import { toQueueError } from '@utils/queue-error.util'
import { ShotReferenceJobService } from './shot-reference-job.service'
import {
  type ShotReferenceJobData,
  type ShotReferenceJobResult,
  shotReferenceJobId,
} from './shot-reference.jobs'

@Processor(QueueName.VIDEO_SHOT_REFERENCE, { concurrency: 1 })
export class ShotReferenceProcessor extends WorkerHost {
  constructor(private readonly jobService: ShotReferenceJobService) {
    super()
  }

  async process(job: Job<ShotReferenceJobData>): Promise<ShotReferenceJobResult> {
    if (job.name !== JobName.SHOT_REFERENCE_GENERATE) {
      throw new UnrecoverableError(`未知的 video-shot-reference 任务：${job.name}`)
    }
    try {
      return await this.jobService.run(
        job.data,
        job.id ?? shotReferenceJobId(job.data.generationId, job.data.shotIndex, job.data.round),
      )
    } catch (error) {
      throw toQueueError(error)
    }
  }
}