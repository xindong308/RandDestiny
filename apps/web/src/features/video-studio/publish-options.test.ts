/**
 * @file 成片设置选项与投放位置展示名测试
 * @description 覆盖画幅选项与展示文案、时长选项合并，以及发布登记的投放位置短名。
 */
import { VIDEO_DURATION_MAX_SEC } from '@knowframe/shared'
import { describe, expect, it } from 'vitest'
import { ASPECT_RATIO_OPTIONS, buildDurationOptions, placementShortLabel } from './publish-options'

describe('ASPECT_RATIO_OPTIONS', () => {
  it('横屏、竖屏与方屏并列，不预设默认值', () => {
    expect(ASPECT_RATIO_OPTIONS).toEqual([
      { value: '9:16', label: '竖屏 9:16（抖音/快手）' },
      { value: '16:9', label: '横屏 16:9（B 站/YouTube）' },
      { value: '1:1', label: '方屏 1:1' },
    ])
  })
})

describe('buildDurationOptions', () => {
  it('合并当前取值并升序排列', () => {
    const values = buildDurationOptions(12).map(option => option.value)
    expect(values).toContain(12)
    expect(values).toEqual([...values].sort((a, b) => a - b))
  })

  it('超出允许范围的取值不加入', () => {
    expect(buildDurationOptions(VIDEO_DURATION_MAX_SEC + 1).map(o => o.value)).not.toContain(
      VIDEO_DURATION_MAX_SEC + 1,
    )
    expect(buildDurationOptions()[0]).toEqual({ value: 15, label: '15 秒' })
  })
})

describe('placementShortLabel', () => {
  it('名称不以平台名开头时保持原样', () => {
    expect(placementShortLabel('抖音', '信息流（推荐页）')).toBe('信息流（推荐页）')
    expect(placementShortLabel('YouTube', 'Shorts')).toBe('Shorts')
  })

  it('名称以平台名开头时去掉重复的平台前缀', () => {
    expect(placementShortLabel('抖音', '抖音 · 信息流（推荐页）')).toBe('信息流（推荐页）')
  })
})
