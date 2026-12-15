/**
 * @file 短剧预设表单规则测试
 * @description 覆盖题材列表的快捷排序、按题材预填的默认选项（情绪、人称、节奏、结尾引导、画面风格与建议时长）与任务详情中的短剧配置摘要。
 */
import { DramaGenreId } from '@knowframe/shared'
import { describe, expect, it } from 'vitest'
import { formatDramaSummary, getDramaPresetDefaults, getQuickGenres } from './drama-preset-form'

describe('getQuickGenres', () => {
  it('快捷题材排在前，非快捷题材按定义顺序排在后', () => {
    const genres = getQuickGenres()
    expect(genres[0]?.id).toBe(DramaGenreId.URBAN_ROMANCE)
    expect(genres.map(genre => genre.id)).toContain(DramaGenreId.SUSPENSE_TWIST)
    const quickCount = genres.filter(genre => genre.quick).length
    expect(genres.slice(0, quickCount).every(genre => genre.quick)).toBe(true)
  })
})

describe('getDramaPresetDefaults', () => {
  it('按题材默认值预填情绪、人称、节奏、结尾引导、画面风格与建议时长', () => {
    expect(getDramaPresetDefaults(DramaGenreId.URBAN_ROMANCE)).toEqual({
      mood: 'heartwarming',
      narrativePerson: 'third',
      pace: 'moderate',
      ctaId: 'comment',
      visualStyle: '电影感',
      durationSec: 60,
    })
    expect(getDramaPresetDefaults(DramaGenreId.SUSPENSE_TWIST)).toMatchObject({
      mood: 'suspense',
      ctaId: 'comment',
      durationSec: 60,
    })
    // 搞笑段子建议 30–120 秒，最短选项是 30 秒
    expect(getDramaPresetDefaults(DramaGenreId.COMEDY_SKIT).durationSec).toBe(30)
    // 穿越系统流建议 90–300 秒，最短选项是 90 秒
    expect(getDramaPresetDefaults(DramaGenreId.TIME_TRAVEL_SYSTEM).durationSec).toBe(90)
  })
})

describe('formatDramaSummary', () => {
  it('按 题材 · 情绪 · 人称 · 节奏 · 结尾引导 输出中文摘要', () => {
    expect(
      formatDramaSummary({
        genreId: DramaGenreId.URBAN_ROMANCE,
        mood: 'heartwarming',
        narrativePerson: 'third',
        pace: 'moderate',
        coreConflict: null,
        ctaId: 'comment',
      }),
    ).toBe('都市情感 · 温暖 · 第三人称 · 适中 · 引导评论')
  })
})
