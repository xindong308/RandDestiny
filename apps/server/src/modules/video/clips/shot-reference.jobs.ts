/**
 * @file 分镜参考图任务与纯函数
 * @description 定义 video-shot-reference 队列的任务数据、确定性 jobId 与图片存储 key；jobId 带镜头序号与版本号，同一镜头重复提交会被去重，版本号变化后旧任务按过期处理。
 */

export interface ShotReferenceJobData {
  generationId: string
  /** 生成任务 shots 中的镜头下标，0 起 */
  shotIndex: number
  /** 提交时该镜头的参考图版本号；镜头已有更新的版本时任务过期 */
  round: number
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

export function shotReferenceStorageKey(generationId: string, shotIndex: number, ext: string): string {
  return `video-studio/shots/${generationId}/${shotIndex}/reference.${ext}`
}