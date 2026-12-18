/**
 * @file 根组件
 * @description 注册全局 Provider：主题模式（默认暗色、可切回浅色）、Ant Design 中文主题（按模式切换深浅令牌）、TanStack Query 与路由；免登录，直接进入短剧工作室。
 */
import { App as AntApp, ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { queryClient } from '@/lib/query-client'
import { router } from './router'
import { DARK_THEME } from './theme-dark'
import { LIGHT_THEME } from './theme-light'
import { useThemeMode } from './theme-mode-context'
import { ThemeModeProvider } from './ThemeModeProvider'

function ThemedShell(): React.JSX.Element {
  const { mode } = useThemeMode()
  return (
    <ConfigProvider locale={zhCN} theme={mode === 'dark' ? DARK_THEME : LIGHT_THEME}>
      <AntApp>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  )
}

export function App(): React.JSX.Element {
  return (
    <ThemeModeProvider>
      <ThemedShell />
    </ThemeModeProvider>
  )
}
