/**
 * @file 短剧预设 schema 测试
 * @description 覆盖 VideoDramaOptionsSchema 的合法与非法样例，以及 resolveVideoDramaOptions 与 suggestVideoDramaDuration 的补全逻辑。
 */
import { describe, expect, it } from 'vitest'
import {
  DramaGenreId,
  DramaMood,
  DramaNarrativePerson,
  DramaPace,
  DramaEndingCtaId,
} from '../enums/video-drama.enum'
import {
  VIDEO_DURATION_OPTIONS,
  VIDEO_DURATION_MAX_SEC,
  VIDEO_MAX_SHOTS,
} from '../constants/video-studio.constants'
import {
  resolveVideoDramaOptions,
  suggestVideoDramaDuration,
  VideoDramaOptionsSchema,
} from '../schemas/video-drama.schema'

describe('VideoDramaOptionsSchema', () => {
  it('接受合法的完整短剧配置', () => {
    const parsed = VideoDramaOptionsSchema.safeParse({
      genreId: DramaGenreId.SUSPENSE_TWIST,
      mood: DramaMood.SUSPENSE,
      narrativePerson: DramaNarrativePerson.THIRD,
      pace: DramaPace.FAST,
      coreConflict: '失踪的女儿出现在陌生人的直播里',
      ctaId: DramaEndingCtaId.COMMENT,
    })
    expect(parsed.success).toBe(true)
  })

  it('允许 coreConflict 为 null', () => {
    const parsed = VideoDramaOptionsSchema.safeParse({
      genreId: DramaGenreId.COMEDY_SKIT,
      mood: DramaMood.HUMOR,
      narrativePerson: DramaNarrativePerson.FIRST,
      pace: DramaPace.MODERATE,
      coreConflict: null,
      ctaId: DramaEndingCtaId.LIKE_COLLECT,
    })
    expect(parsed.success).toBe(true)
  })

  it('拒绝未知的题材', () => {
    const parsed = VideoDramaOptionsSchema.safeParse({
      genreId: 'not_a_genre',
      mood: DramaMood.HUMOR,
      narrativePerson: DramaNarrativePerson.THIRD,
      pace: DramaPace.MODERATE,
      coreConflict: null,
      ctaId: DramaEndingCtaId.FOLLOW,
    })
    expect(parsed.success).toBe(false)
  })

  it('拒绝超长的核心冲突', () => {
    const parsed = VideoDramaOptionsSchema.safeParse({
      genreId: DramaGenreId.URBAN_ROMANCE,
      mood: DramaMood.HEARTWARMING,
      narrativePerson: DramaNarrativePerson.THIRD,
      pace: DramaPace.SLOW,
      coreConflict: '长'.repeat(301),
      ctaId: DramaEndingCtaId.COMMENT,
    })
    expect(parsed.success).toBe(false)
  })
})

describe('resolveVideoDramaOptions', () => {
  it('按题材默认值补全未填写的选项', () => {
    const resolved = resolveVideoDramaOptions({ genreId: DramaGenreId.WORKPLACE_REVENGE })
    expect(resolved.genreId).toBe(DramaGenreId.WORKPLACE_REVENGE)
    expect(resolved.mood).toBe(DramaMood.RELIEF)
    expect(resolved.narrativePerson).toBe(DramaNarrativePerson.THIRD)
    expect(resolved.pace).toBe(DramaPace.MODERATE)
    expect(resolved.coreConflict).toBeNull()
    expect(resolved.ctaId).toBe(DramaEndingCtaId.FOLLOW)
  })

  it('保留用户显式填写的选项', () => {
    const resolved = resolveVideoDramaOptions({
      genreId: DramaGenreId.SUSPENSE_TWIST,
      mood: DramaMood.TENSE,
      pace: DramaPace.FAST,
      coreConflict: '  每天醒来都在重复同一天  ',
    })
    expect(resolved.mood).toBe(DramaMood.TENSE)
    expect(resolved.pace).toBe(DramaPace.FAST)
    expect(resolved.coreConflict).toBe('每天醒来都在重复同一天')
  })

  it('未知题材抛错', () => {
    expect(() => resolveVideoDramaOptions({ genreId: 'nope' as DramaGenreId })).toThrow()
  })
})

describe('suggestVideoDramaDuration', () => {
  it('返回题材时长区间内最短的时长选项', () => {
    const suggested = suggestVideoDramaDuration(DramaGenreId.COMEDY_SKIT)
    expect(VIDEO_DURATION_OPTIONS).toContain(suggested)
  })

  it('长片题材的建议时长不超过成片上限', () => {
    for (const genre of Object.values(DramaGenreId)) {
      expect(suggestVideoDramaDuration(genre)).toBeLessThanOrEqual(VIDEO_DURATION_MAX_SEC)
    }
  })
})

describe('短剧时长与镜头常量', () => {
  it('成片上限 300 秒、镜头上限 24', () => {
    expect(VIDEO_DURATION_MAX_SEC).toBe(300)
    expect(VIDEO_MAX_SHOTS).toBe(24)
    expect(VIDEO_DURATION_OPTIONS).toEqual([15, 30, 45, 60, 90, 120, 180, 240, 300])
  })
})
