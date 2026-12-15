/**
 * @file 短剧视频预设 schema
 * @description 定义生成任务保存的短剧配置（题材、情绪基调、叙事人称、节奏、核心冲突、结尾引导），以及把用户填写的部分选项按题材默认值补全的纯函数和按题材建议时长挑选时长选项的纯函数；前端预填与后端落库使用同一套规则。
 */
import { z } from 'zod'
import { VIDEO_DURATION_OPTIONS } from '../constants/video-studio.constants'
import {
  findVideoDramaGenre,
  VIDEO_MAX_DRAMA_CONFLICT,
  type VideoDramaGenre,
} from '../constants/video-drama.constants'
import {
  DramaEndingCtaId,
  DramaGenreId,
  DramaMood,
  DramaNarrativePerson,
  DramaPace,
} from '../enums/video-drama.enum'

/** 生成任务保存的短剧配置；自由创作的任务为 null */
export const VideoDramaOptionsSchema = z.object({
  genreId: z.enum(DramaGenreId),
  mood: z.enum(DramaMood),
  narrativePerson: z.enum(DramaNarrativePerson),
  pace: z.enum(DramaPace),
  /** 一句话核心冲突；为空时由 Agent 按题材自拟 */
  coreConflict: z.string().max(VIDEO_MAX_DRAMA_CONFLICT).nullable(),
  ctaId: z.enum(DramaEndingCtaId),
})
export type VideoDramaOptions = z.infer<typeof VideoDramaOptionsSchema>

export type VideoDramaOptionsInput = Pick<VideoDramaOptions, 'genreId'> &
  Partial<Omit<VideoDramaOptions, 'genreId'>>

function requireGenre(id: DramaGenreId): VideoDramaGenre {
  const genre = findVideoDramaGenre(id)
  if (!genre) throw new Error(`不支持的短剧题材：${id}`)
  return genre
}

/** 用题材默认值补全未填写的选项 */
export function resolveVideoDramaOptions(input: VideoDramaOptionsInput): VideoDramaOptions {
  const genre = requireGenre(input.genreId)
  return {
    genreId: genre.id,
    mood: input.mood ?? genre.defaultMood,
    narrativePerson: input.narrativePerson ?? DramaNarrativePerson.THIRD,
    pace: input.pace ?? DramaPace.MODERATE,
    coreConflict: input.coreConflict?.trim() || null,
    ctaId: input.ctaId ?? genre.defaultCtaId,
  }
}

/** 题材建议时长区间内最短的时长选项，控制生成成本；区间内没有选项时取区间下限 */
export function suggestVideoDramaDuration(genreId: DramaGenreId): number {
  const [min, max] = requireGenre(genreId).durationRange
  return VIDEO_DURATION_OPTIONS.find(sec => sec >= min && sec <= max) ?? min
}
