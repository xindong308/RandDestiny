/**
 * @file 主题配色对比度测试
 * @description 用 WCAG 对比度公式核对深浅两套主题的关键配色：正文与次要文字相对底色 ≥ 4.5:1，暗色下的可交互控件边框相对卡片底色 ≥ 3:1。
 */
import { describe, expect, it } from 'vitest'
import { contrastRatio, parseHexColor } from '../lib/color-contrast'
import { DARK_PALETTE } from './theme-dark'
import { LIGHT_PALETTE } from './theme-light'

const TEXT_MIN = 4.5
const CONTROL_MIN = 3

describe('对比度计算', () => {
  it('黑白对比度为 21，同色为 1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5)
  })

  it('支持三位简写并拒绝非法写法', () => {
    expect(parseHexColor('#fff')).toEqual([255, 255, 255])
    expect(() => parseHexColor('white')).toThrow()
  })
})

describe.each([
  { name: '浅色', palette: LIGHT_PALETTE },
  { name: '暗色', palette: DARK_PALETTE },
])('$name主题的文字对比度', ({ palette }) => {
  it('正文相对卡片底色 ≥ 4.5:1', () => {
    expect(contrastRatio(palette.text, palette.surface)).toBeGreaterThanOrEqual(TEXT_MIN)
  })

  it('次要文字相对卡片底色 ≥ 4.5:1', () => {
    expect(contrastRatio(palette.muted, palette.surface)).toBeGreaterThanOrEqual(TEXT_MIN)
  })

  it('正文相对内容画布 ≥ 4.5:1', () => {
    expect(contrastRatio(palette.text, palette.canvas)).toBeGreaterThanOrEqual(TEXT_MIN)
  })

  it.each(['success', 'warning', 'error', 'info'] as const)('状态色 %s 在卡片上 ≥ 4.5:1', key => {
    expect(contrastRatio(palette[key], palette.surface)).toBeGreaterThanOrEqual(TEXT_MIN)
  })
})

describe('暗色下的控件边框', () => {
  it('相对卡片底色 ≥ 3:1', () => {
    expect(contrastRatio(DARK_PALETTE.controlBorder, DARK_PALETTE.surface)).toBeGreaterThanOrEqual(
      CONTROL_MIN,
    )
  })

  it('相对内容画布 ≥ 3:1', () => {
    expect(contrastRatio(DARK_PALETTE.controlBorder, DARK_PALETTE.canvas)).toBeGreaterThanOrEqual(
      CONTROL_MIN,
    )
  })
})
