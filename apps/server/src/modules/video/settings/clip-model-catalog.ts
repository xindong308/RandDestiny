/**
 * @file 镜头模型能力校验
 * @description 提交镜头生成前按视频模型声明的画质、时长、首帧、声音与参考图数量校验，并返回可直接展示给用户的失败原因；同时提供按上限裁剪参考图的纯函数，保留顺序为「首帧、出场角色设定图、补充参考图」。不调用生成服务，也不读取配置。
 */
import {
  VideoClipGuideMode,
  type VideoClipResolution,
} from '@knowframe/shared'
import type { VideoModelConfig } from '@integrations/model-runtime.port'
import type { VideoGenInput } from '@integrations/video-gen/video-gen.port'

/** 单次镜头生成的绝对时长上限 */
export const CLIP_DURATION_MAX_SEC = 45

export interface ClipSpecCheck {
  model: VideoModelConfig
  resolution: VideoClipResolution
}

/** 合法返回 null，否则返回失败原因（由调用方转换为 400 校验错误） */
export function describeClipSpecProblem(input: ClipSpecCheck): string | null {
  if (input.model.resolutions.includes(input.resolution)) return null
  return `视频模型 ${input.model.label}（${input.model.id}）不支持 ${input.resolution} 画质，可选：${input.model.resolutions.join('、')}`
}

export function describeClipDurationProblem(
  model: VideoModelConfig,
  durationSec: number,
): string | null {
  if (durationSec > CLIP_DURATION_MAX_SEC)
    return `单个镜头不能超过 ${CLIP_DURATION_MAX_SEC} 秒，请拆分镜头`
  if (durationSec > model.maxDurationSec)
    return `视频模型 ${model.label}（${model.id}）单次最多生成 ${model.maxDurationSec} 秒，当前镜头为 ${durationSec} 秒`
  return null
}

export function describeClipGuideProblem(
  model: VideoModelConfig,
  guideMode: VideoClipGuideMode,
  audio: boolean,
): string | null {
  if (guideMode === VideoClipGuideMode.FIRST_FRAME && !model.supportsFirstFrame)
    return `视频模型 ${model.label}（${model.id}）不支持首帧引导，请改用参考图引导或其他模型`
  if (audio && !model.supportsAudio)
    return `视频模型 ${model.label}（${model.id}）不支持原生声音，请关闭声音或改选其他模型`
  return null
}

export function describeClipReferenceProblem(
  model: VideoModelConfig,
  referenceCount: number,
): string | null {
  if (referenceCount === 0) return null
  if (model.maxReferenceImages <= 0)
    return `视频模型 ${model.label}（${model.id}）不支持参考图，请改用首帧引导或其他模型`
  return null
}

/** 按模型上限裁剪参考图；顺序已由生成计划按「首帧、角色设定图、补充参考图」排好 */
export function limitClipReferences(input: VideoGenInput, maxReferenceImages: number): VideoGenInput {
  if (!input.references || input.references.length <= maxReferenceImages) return input
  return { ...input, references: input.references.slice(0, maxReferenceImages) }
}
