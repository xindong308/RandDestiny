/**
 * @file 短剧预设表单规则
 * @description 生成任务“AI 生成剧本”模式的纯函数：列出全部题材（快捷卡片在前）、选择题材时预填的默认选项（情绪基调、叙事人称、节奏、结尾引导、画面风格与建议时长），以及任务详情中短剧配置的摘要文字；默认值规则与服务端共用 shared 中的 resolveVideoDramaOptions。
 */
import {
  findVideoDramaGenre,
  resolveVideoDramaOptions,
  suggestVideoDramaDuration,
  VIDEO_DRAMA_ENDING_CTAS,
  VIDEO_DRAMA_GENRES,
  VIDEO_DRAMA_MOODS,
  VIDEO_DRAMA_NARRATIVE_PERSONS,
  VIDEO_DRAMA_PACES,
  type DramaEndingCtaId,
  type DramaGenreId,
  type DramaMood,
  type DramaNarrativePerson,
  type DramaPace,
  type VideoDramaGenre,
  type VideoDramaOptions,
} from '@knowframe/shared'

/** 选择题材后预填到表单的字段 */
export interface DramaPresetDefaults {
  mood: DramaMood
  narrativePerson: DramaNarrativePerson
  pace: DramaPace
  ctaId: DramaEndingCtaId
  visualStyle: string
  durationSec: number
}

/** 题材快捷卡片在前 */
export function getQuickGenres(): readonly VideoDramaGenre[] {
  return [
    ...VIDEO_DRAMA_GENRES.filter(genre => genre.quick),
    ...VIDEO_DRAMA_GENRES.filter(genre => !genre.quick),
  ]
}

export function getDramaPresetDefaults(genreId: DramaGenreId): DramaPresetDefaults {
  const options = resolveVideoDramaOptions({ genreId })
  const genre = findVideoDramaGenre(genreId)
  return {
    mood: options.mood,
    narrativePerson: options.narrativePerson,
    pace: options.pace,
    ctaId: options.ctaId,
    visualStyle: genre?.defaultVisualStyle ?? '',
    durationSec: suggestVideoDramaDuration(genreId),
  }
}

const labelOf = <T extends string>(options: readonly { id: T; label: string }[], id: T): string =>
  options.find(item => item.id === id)?.label ?? id

/** 任务详情中的短剧配置摘要：题材 · 情绪 · 人称 · 节奏 · 结尾引导 */
export function formatDramaSummary(drama: VideoDramaOptions): string {
  const genre = findVideoDramaGenre(drama.genreId)?.label ?? drama.genreId
  return [
    genre,
    labelOf(VIDEO_DRAMA_MOODS, drama.mood),
    labelOf(VIDEO_DRAMA_NARRATIVE_PERSONS, drama.narrativePerson),
    labelOf(VIDEO_DRAMA_PACES, drama.pace),
    labelOf(VIDEO_DRAMA_ENDING_CTAS, drama.ctaId),
  ].join(' · ')
}
