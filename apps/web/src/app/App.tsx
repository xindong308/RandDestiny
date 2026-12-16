/**
 * @file 根组件
 * @description 注册全局 Provider：Ant Design 中文主题（统一品牌蓝、加深次要文字、占位文字、状态文字与浅底标签文字保证对比度、浅灰内容底与白色侧栏两层背景、统一圆角与三级阴影）、TanStack Query 与路由；免登录，直接进入短剧工作室。
 */
import { App as AntApp, ConfigProvider, type ThemeConfig } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { queryClient } from '@/lib/query-client'
import { router } from './router'

const BRAND_BLUE = '#255ee8'

// 卡片贴地一档阴影给容器，最深一档留给弹层；悬浮抬升在 global.css 中按需追加
const SHADOW_CARD = '0 1px 2px rgba(20, 41, 74, 0.04), 0 10px 26px -22px rgba(20, 41, 74, 0.3)'

// 默认的 45% 黑次要文字、25% 黑占位文字与浅色状态文字在白底上只有约 1.8:1–3.4:1，达不到 4.5:1
const THEME: ThemeConfig = {
  token: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    fontSize: 14,
    colorText: '#182339',
    colorTextHeading: '#101c31',
    colorBorder: '#d8e0ec',
    colorBorderSecondary: '#e6ebf3',
    colorSplit: '#edf1f7',
    colorPrimary: BRAND_BLUE,
    colorInfo: BRAND_BLUE,
    colorLink: BRAND_BLUE,
    colorTextSecondary: '#5c6370',
    colorTextDescription: '#5c6370',
    colorTextPlaceholder: '#6e7480',
    colorTextTertiary: '#6e7480',
    colorSuccessText: '#237804',
    colorWarningText: '#995c00',
    colorErrorText: '#cf1322',
    colorBgLayout: '#f5f7fb',
    colorFillAlter: '#f6f8fc',
    borderRadius: 9,
    borderRadiusLG: 14,
    borderRadiusSM: 7,
    boxShadowTertiary: SHADOW_CARD,
  },
  components: {
    Layout: { headerBg: '#ffffff', siderBg: '#ffffff', bodyBg: '#f5f7fb' },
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
      colorSuccess: '#237804',
      colorWarning: '#995c00',
      colorError: '#c41d1d',
      colorInfo: '#1554c0',
      blue7: '#1554c0',
      green7: '#237804',
      gold7: '#995c00',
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

export function App(): React.JSX.Element {
  return (
    <ConfigProvider locale={zhCN} theme={THEME}>
      <AntApp>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  )
}
