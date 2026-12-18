/**
 * @file 颜色对比度计算
 * @description 按 WCAG 2.1 的相对亮度定义计算两个十六进制颜色的对比度，只供主题配色的单元测试核对可读性，不参与界面渲染。
 */

/** 解析 #rgb / #rrggbb，遇到其它写法直接抛错，避免测试里静默通过 */
export function parseHexColor(hex: string): [number, number, number] {
  const value = hex.trim().replace(/^#/, '')
  const expanded =
    value.length === 3
      ? value
          .split('')
          .map(char => char + char)
          .join('')
      : value
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) throw new Error(`不是合法的十六进制颜色：${hex}`)
  return [
    Number.parseInt(expanded.slice(0, 2), 16),
    Number.parseInt(expanded.slice(2, 4), 16),
    Number.parseInt(expanded.slice(4, 6), 16),
  ]
}

function channelToLinear(channel: number): number {
  const srgb = channel / 255
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexColor(hex)
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b)
}

/** 对比度比值，范围 1–21；结果与两者的先后顺序无关 */
export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a)
  const second = relativeLuminance(b)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}
