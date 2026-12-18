/**
 * @file 主题模式上下文
 * @description 声明主题模式上下文类型与读取 hook；Provider 组件在 ThemeModeProvider.tsx 中，两者分开以保持组件文件的快速刷新边界。
 */
import { createContext, useContext } from 'react'
import type { ThemeMode } from '@/lib/theme-mode'

export interface ThemeModeController {
  mode: ThemeMode
  toggle: () => void
}

export const ThemeModeContext = createContext<ThemeModeController | undefined>(undefined)

export function useThemeMode(): ThemeModeController {
  const value = useContext(ThemeModeContext)
  if (!value) throw new Error('useThemeMode 必须在 ThemeModeProvider 内使用')
  return value
}
