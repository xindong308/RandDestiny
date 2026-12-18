/**
 * @file 分镜参考图任务与纯函数
 * @description 定义 video-shot-reference 队列的任务数据、确定性 jobId 与图片存储 key；每张图一条记录，jobId 带镜头序号与版本号，存储 key 带角色与图片 id，保证同一镜头多张图不冲突。
 */
import { ShotReferenceRole } from '@knowframe/shared'

export interface ShotReferenceJobData {
  generationId: string
  /** 生成任务 shots 中的镜头下标，0 起 */
  shotIndex: number
  /** 目标分镜参考图记录 id，用于写回对应记录 */
  referenceId: string
  /** 该镜头第几次提交生成，用于幂等 jobId */
  round: number
  /** 生成的首帧或参考图角色 */
  role: ShotReferenceRole
  /** 提交时定格的分镜参考图模型标识；执行期间切换默认模型不影响本轮 */
  modelId?: string
}

export interface ShotReferenceJobResult {
  generationId: string
  skipped: boolean
}

export function shotReferenceJobId(generationId: string, shotIndex: number, round: number): string {
  return `${generationId}-shotref-${shotIndex}-${round}`
}

export function shotReferenceStorageKey(
  generationId: string,
  shotIndex: number,
  role: ShotReferenceRole,
  id: string,
  ext: string,
): string {
  const roleDir = role === ShotReferenceRole.FIRST_FRAME ? 'first-frame' : 'reference'
  return `video-studio/generations/${generationId}/shots/${shotIndex}/${roleDir}/${id}.${ext}`
}