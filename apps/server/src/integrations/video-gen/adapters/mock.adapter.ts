/**
 * @file 视频生成 mock 适配器
 * @description 确定性返回任务与占位 MP4 文件头供离线单元测试；快照结构与云端一致，只在开启声音时记录 audio；只用于测试，不进入生产运行。
 */
import { VideoClipResolution, VideoClipStatus } from '@knowframe/shared'
import {
  VideoGenRequestSchema,
  type VideoGenInput,
  type VideoGenPort,
  type VideoGenRequest,
  type VideoGenStatus,
} from '../video-gen.port'

export class MockVideoGenAdapter implements VideoGenPort {
  readonly engine = { id: 'mock', label: '模拟镜头生成' }

  async prepare(input: VideoGenInput): Promise<VideoGenRequest> {
    return VideoGenRequestSchema.parse({
      ...input,
      ...(input.audio === true ? { audio: true } : {}),
      provider: 'mock',
      endpoint: 'mock',
      apiRoot: 'mock',
      remoteModel: 'mock',
      apiVersion: 'mock-v1',
      model: input.model ?? 'mock',
      resolution: input.resolution ?? VideoClipResolution.P720,
    })
  }

  async submit(_request: VideoGenRequest, requestId: string): Promise<string> {
    return requestId
  }

  async findSubmission(_request: VideoGenRequest, requestId: string): Promise<string | null> {
    return requestId
  }

  async getStatus(): Promise<VideoGenStatus> {
    return { status: VideoClipStatus.GENERATED }
  }

  async getResult(): Promise<Buffer> {
    return Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(12)])
  }
}
