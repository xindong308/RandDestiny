/**
 * @file 视频生成提交错误
 * @description 素材错误表示提交付费任务之前就已失败，可以安全重试；提交拒绝错误表示服务明确拒绝入队；其他网络错误与不完整响应必须视为提交结果未知。
 */
import { IntegrationError } from '../integration.error'

export class VideoGenSubmissionRejectedError extends IntegrationError {
  constructor(
    message = '云端视频服务拒绝创建任务，请核对模型与输入后重新生成。',
  ) {
    super('video-gen', message, false)
  }
}

/** 提交任务之前准备素材（如读取参考图）失败：此时一定还没有创建付费任务，可以安全地重新提交 */
export class VideoGenAssetError extends IntegrationError {
  constructor(message: string, retryable: boolean) {
    super('video-gen', message, retryable)
  }
}
