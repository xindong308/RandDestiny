/**
 * @file 镜头模型目录校验
 * @description 提交镜头生成前按目录校验两件事：模型标识必须在目录中，所选画质必须被该模型声明；返回可直接展示给用户的失败原因。不调用生成服务，也不读取配置。
 */
import type { VideoClipModelEntryInput, VideoClipResolution } from '@knowframe/shared'

export interface ClipSpecCheck {
  models: readonly VideoClipModelEntryInput[]
  model: string
  resolution: VideoClipResolution
}

/** 合法返回 null，否则返回失败原因（由调用方转换为 400 校验错误） */
export function describeClipSpecProblem(input: ClipSpecCheck): string | null {
  const entry = input.models.find(item => item.id === input.model)
  if (!entry) {
    return `镜头模型 ${input.model} 不在模型设置的可选目录中，请先在模型设置中添加或改选其他模型`
  }
  if (entry.resolutions.includes(input.resolution)) return null
  return `模型 ${entry.label}（${entry.id}）不支持 ${input.resolution} 画质，可选：${entry.resolutions.join('、')}`
}
