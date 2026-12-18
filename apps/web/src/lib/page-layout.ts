/**
 * @file 页面布局断点
 * @description 统一的栏数规则与表格滚动策略：可用宽度不小于 1280px 为双栏，以下为单栏；
 *   表格只在视口窄于 768px 时启用横向滚动。global.css 中 .page-two-col 的断点与 --kf-aside-width
 *   必须与这里的常量保持一致。
 */
import { useEffect, useState } from 'react'

export const TWO_COLUMN_MIN_WIDTH = 1280
/** 辅助栏宽度，与 global.css 的 --kf-aside-width 一致 */
export const ASIDE_WIDTH = 360
/** 视口窄于该宽度时表格才允许横向滚动，宽屏用比例列宽自适应 */
export const TABLE_SCROLL_MAX_WIDTH = 768
/** 窄屏下表格的最小宽度，避免关键列被压到无法阅读 */
const TABLE_SCROLL_WIDTH = 720

export type PageColumns = 1 | 2

export function columnsForWidth(width: number): PageColumns {
  return width >= TWO_COLUMN_MIN_WIDTH ? 2 : 1
}

/** 窄屏返回 antd Table 的 scroll 配置，宽屏返回 undefined 让列宽按比例分配 */
export function tableScrollForWidth(width: number): { x: number } | undefined {
  return width < TABLE_SCROLL_MAX_WIDTH ? { x: TABLE_SCROLL_WIDTH } : undefined
}

/** 订阅视口宽度；没有 window 时按宽屏处理，避免首屏误产出横向滚动 */
function useViewportWidth(): number {
  const [width, setWidth] = useState(() =>
    typeof window === 'undefined' ? TWO_COLUMN_MIN_WIDTH : window.innerWidth,
  )

  useEffect(() => {
    const sync = (): void => setWidth(window.innerWidth)
    window.addEventListener('resize', sync)
    sync()
    return () => window.removeEventListener('resize', sync)
  }, [])

  return width
}

/** 数据表格的滚动配置，跟随视口宽度变化 */
export function useTableScroll(): { x: number } | undefined {
  return tableScrollForWidth(useViewportWidth())
}
