/**
 * @file 页面布局断点测试
 * @description 验证栏数规则在 1280px 边界两侧的取值、表格滚动只在 768px 以下启用，以及布局常量落在合理区间。
 */
import { describe, expect, it } from 'vitest'
import {
  ASIDE_WIDTH,
  columnsForWidth,
  TABLE_SCROLL_MAX_WIDTH,
  tableScrollForWidth,
  TWO_COLUMN_MIN_WIDTH,
} from './page-layout'

describe('columnsForWidth', () => {
  it('1280 及以上为双栏', () => {
    expect(columnsForWidth(1280)).toBe(2)
    expect(columnsForWidth(1440)).toBe(2)
    expect(columnsForWidth(2560)).toBe(2)
  })

  it('小于 1280 为单栏', () => {
    expect(columnsForWidth(1279)).toBe(1)
    expect(columnsForWidth(1024)).toBe(1)
    expect(columnsForWidth(768)).toBe(1)
  })
})

describe('tableScrollForWidth', () => {
  it('768 以下才启用横向滚动', () => {
    expect(tableScrollForWidth(767)).toBeDefined()
    expect(tableScrollForWidth(760)?.x).toBeGreaterThan(0)
    expect(tableScrollForWidth(768)).toBeUndefined()
    expect(tableScrollForWidth(1024)).toBeUndefined()
    expect(tableScrollForWidth(1440)).toBeUndefined()
  })
})

describe('布局常量', () => {
  it('断点与辅助栏宽度落在可用区间', () => {
    expect(TWO_COLUMN_MIN_WIDTH).toBe(1280)
    expect(TABLE_SCROLL_MAX_WIDTH).toBe(768)
    expect(ASIDE_WIDTH).toBeGreaterThanOrEqual(320)
    expect(ASIDE_WIDTH).toBeLessThanOrEqual(400)
  })
})
