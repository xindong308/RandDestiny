/**
 * @file 浅色主题
 * @description 浅色模式下的 Ant Design 令牌与组件级覆盖：统一品牌蓝、加深次要文字、占位文字、状态文字与浅底标签文字保证对比度，浅灰内容底与白色侧栏两层背景，统一圆角与卡片阴影。
 */

const BRAND_BLUE = '#255ee8'

// 卡片贴地一档阴影给容器，最深一档留给弹层；悬浮抬升在 global.css 中按需追加
const SHADOW_CARD = '0 1px 2px rgba(20, 41, 74, 0.04), 0 10px 26px -22px rgba(20, 41, 74, 0.3)'

// 默认的 45% 黑次要文字、25% 黑占位文字与浅色状态文字在白底上只有约 1.8:1–3.4:1，达不到 4.5:1
export const LIGHT_PALETTE = {
  /** 内容画布底色，也是页面最底层背景 */
  canvas: '#f5f7fb',
  /** 卡片与容器底色 */
  surface: '#ffffff',
  /** 正文文字 */
  text: '#182339',
  /** 页头标题 */
  heading: '#101c31',
  /** 次要说明文字 */
  muted: '#5c6370',
  /** 控件边框（输入框、按钮） */
  controlBorder: '#d8e0ec',
  /** 卡片与表格的分割边框，只求可见 */
  line: '#e3e8f0',
  success: '#237804',
  warning: '#995c00',
  error: '#cf1322',
  info: '#1554c0',
} as const

export const LIGHT_THEME = {
  token: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    fontSize: 14,
    colorText: LIGHT_PALETTE.text,
    colorTextHeading: LIGHT_PALETTE.heading,
    colorBorder: LIGHT_PALETTE.controlBorder,
    colorBorderSecondary: '#e6ebf3',
    colorSplit: '#edf1f7',
    colorPrimary: BRAND_BLUE,
    colorInfo: BRAND_BLUE,
    colorLink: BRAND_BLUE,
    colorTextSecondary: LIGHT_PALETTE.muted,
    colorTextDescription: LIGHT_PALETTE.muted,
    colorTextPlaceholder: '#6e7480',
    colorTextTertiary: '#6e7480',
    colorSuccessText: LIGHT_PALETTE.success,
    colorWarningText: LIGHT_PALETTE.warning,
    colorErrorText: LIGHT_PALETTE.error,
    colorBgLayout: LIGHT_PALETTE.canvas,
    colorFillAlter: '#f6f8fc',
    borderRadius: 9,
    borderRadiusLG: 14,
    borderRadiusSM: 7,
    boxShadowTertiary: SHADOW_CARD,
  },
  components: {
    Layout: { headerBg: '#ffffff', siderBg: '#ffffff', bodyBg: LIGHT_PALETTE.canvas },
    Menu: {
      itemHeight: 36,
      itemMarginBlock: 2,
      itemMarginInline: 0,
      itemBorderRadius: 8,
      iconSize: 16,
      iconMarginInlineEnd: 12,
      itemColor: '#41516a',
      itemHoverBg: '#f4f7fc',
      itemActiveBg: '#eef3fd',
      itemSelectedColor: '#1b4fd1',
      itemSelectedBg: '#e9f0ff',
      subMenuItemBg: '#ffffff',
      groupTitleColor: '#6b7a92',
    },
    Button: {
      primaryShadow: '0 6px 16px -10px rgba(37, 94, 232, 0.7)',
      defaultShadow: 'none',
      fontWeight: 500,
    },
    Table: {
      headerBg: '#f7f9fd',
      headerColor: '#516078',
      headerSplitColor: 'transparent',
      rowHoverBg: '#f4f8ff',
      borderColor: '#edf1f7',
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
    Segmented: { trackBg: '#eef2f8', itemSelectedColor: '#164bbf', itemColor: '#52617a' },
    Tabs: {
      itemSelectedColor: '#1554c0',
      itemActiveColor: '#1554c0',
      inkBarColor: BRAND_BLUE,
      titleFontSize: 14,
    },
    Statistic: { titleFontSize: 13, contentFontSize: 24 },
    Modal: { titleFontSize: 16 },
    Tooltip: { borderRadius: 8 },
    // 浅底标签的文字默认用 6 / 7 号色，换成同色系更深的一档，配色不变、文字达到 4.5:1
    Tag: {
      colorSuccess: LIGHT_PALETTE.success,
      colorWarning: LIGHT_PALETTE.warning,
      colorError: '#c41d1d',
      colorInfo: LIGHT_PALETTE.info,
      blue7: LIGHT_PALETTE.info,
      green7: LIGHT_PALETTE.success,
      gold7: LIGHT_PALETTE.warning,
      orange7: '#a34400',
      volcano7: '#ad2102',
      red7: '#a8071a',
      cyan7: '#006d75',
      purple7: '#391085',
      magenta7: '#9e1068',
      geekblue7: '#10239e',
      lime7: '#3f6600',
    },
  },
}
