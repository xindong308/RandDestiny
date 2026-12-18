/**
 * @file 暗色主题
 * @description 暗色模式下的 Ant Design 令牌与组件级覆盖：以 darkAlgorithm 为底再覆盖，内容画布 / 卡片 / 浮层三层深色由浅到深，正文与次要文字对比度 ≥ 4.5:1、控件边框相对卡片 ≥ 3:1；品牌蓝整体提亮以免在深色底上发灰。
 */

import { theme } from 'antd'

const BRAND_BLUE = '#4d86ff'

// 深色下的阴影靠黑度堆叠，不用浅色主题那套蓝灰
const SHADOW_CARD = '0 1px 2px rgba(0, 0, 0, 0.45), 0 14px 30px -24px rgba(0, 0, 0, 0.85)'

export const DARK_PALETTE = {
  /** 内容画布底色，页面最底层 */
  canvas: '#0e141d',
  /** 卡片与容器底色 */
  surface: '#161e2b',
  /** 弹层、消息与下拉的底色 */
  elevated: '#1d2635',
  /** 正文文字 */
  text: '#e9eff9',
  /** 页头标题 */
  heading: '#f4f8ff',
  /** 次要说明文字 */
  muted: '#a7b4c8',
  /** 控件边框（输入框、按钮），相对卡片 ≥ 3:1 */
  controlBorder: '#5c6b82',
  /** 卡片与表格的分割边框，只求可见 */
  line: '#2a3446',
  success: '#7ee2a8',
  warning: '#f0c274',
  error: '#ff9b9b',
  info: '#9dc0ff',
} as const

export const DARK_THEME = {
  algorithm: theme.darkAlgorithm,
  token: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    fontSize: 14,
    colorText: DARK_PALETTE.text,
    colorTextHeading: DARK_PALETTE.heading,
    colorBorder: DARK_PALETTE.controlBorder,
    colorBorderSecondary: DARK_PALETTE.line,
    colorSplit: '#243042',
    colorPrimary: BRAND_BLUE,
    colorInfo: BRAND_BLUE,
    colorLink: '#7aa5ff',
    colorTextSecondary: DARK_PALETTE.muted,
    colorTextDescription: DARK_PALETTE.muted,
    colorTextPlaceholder: '#93a1b6',
    colorTextTertiary: '#93a1b6',
    colorSuccessText: DARK_PALETTE.success,
    colorWarningText: DARK_PALETTE.warning,
    colorErrorText: DARK_PALETTE.error,
    colorBgLayout: DARK_PALETTE.canvas,
    colorBgContainer: DARK_PALETTE.surface,
    colorBgElevated: DARK_PALETTE.elevated,
    colorFillAlter: '#1a2230',
    borderRadius: 9,
    borderRadiusLG: 14,
    borderRadiusSM: 7,
    boxShadowTertiary: SHADOW_CARD,
  },
  components: {
    Layout: {
      headerBg: '#111823',
      siderBg: '#111823',
      bodyBg: DARK_PALETTE.canvas,
    },
    Menu: {
      itemHeight: 36,
      itemMarginBlock: 2,
      itemMarginInline: 0,
      itemBorderRadius: 8,
      iconSize: 16,
      iconMarginInlineEnd: 12,
      itemColor: '#aebbd0',
      itemHoverBg: '#1a2331',
      itemActiveBg: '#1b2637',
      itemSelectedColor: '#b9d0ff',
      itemSelectedBg: '#1e3358',
      subMenuItemBg: 'transparent',
      groupTitleColor: '#8d9bb2',
    },
    Button: {
      primaryShadow: '0 6px 16px -10px rgba(0, 0, 0, 0.85)',
      defaultShadow: 'none',
      fontWeight: 500,
    },
    Table: {
      headerBg: '#1a2230',
      headerColor: '#aab7cb',
      headerSplitColor: 'transparent',
      rowHoverBg: '#1b2536',
      borderColor: '#243042',
      cellPaddingBlockSM: 11,
      cellPaddingInlineSM: 12,
    },
    Card: {
      headerHeightSM: 44,
      headerFontSizeSM: 15,
      bodyPaddingSM: 16,
      headerPaddingSM: 16,
      headerBg: 'transparent',
      headerFontSize: 15,
    },
    Segmented: { trackBg: '#131a25', itemSelectedColor: '#b9d0ff', itemColor: '#a3b1c7' },
    Tabs: {
      itemSelectedColor: '#b9d0ff',
      itemActiveColor: '#cfe0ff',
      inkBarColor: BRAND_BLUE,
      titleFontSize: 14,
    },
    Statistic: { titleFontSize: 13, contentFontSize: 24 },
    Modal: { titleFontSize: 16 },
    Tooltip: { borderRadius: 8 },
    // 深色下标签底色是低透明度的同色，文字取亮的一档才能达到 4.5:1
    Tag: {
      colorSuccess: DARK_PALETTE.success,
      colorWarning: DARK_PALETTE.warning,
      colorError: '#ff8f8f',
      colorInfo: DARK_PALETTE.info,
      blue7: DARK_PALETTE.info,
      green7: DARK_PALETTE.success,
      gold7: DARK_PALETTE.warning,
      orange7: '#ffb27a',
      volcano7: '#ff9c8a',
      red7: '#ff8f8f',
      cyan7: '#7fd8dd',
      purple7: '#c9b3ff',
      magenta7: '#ffa6cd',
      geekblue7: '#a3b8ff',
      lime7: '#cfe98a',
    },
  },
}
