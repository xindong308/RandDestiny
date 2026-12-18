/**
 * @file 主题模式 Provider
 * @description 提供当前主题模式与切换函数：初值来自本机存储，切换时写回存储并同步到 <html>；界面其余部分只通过 useThemeMode 读取。
 *   首屏的 data-theme 由 index.html 的内联脚本在绘制前预置，这里负责后续切换。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  applyThemeMode,
  nextThemeMode,
  readThemeMode,
  saveThemeMode,
  type ThemeMode,
} from '@/lib/theme-mode'
import { ThemeModeContext } from './theme-mode-context'

export function ThemeModeProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [mode, setMode] = useState<ThemeMode>(() => readThemeMode())

  useEffect(() => {
    applyThemeMode(mode, document.documentElement)
  }, [mode])

  const toggle = useCallback(() => {
    const next = nextThemeMode(mode)
    saveThemeMode(next)
    setMode(next)
  }, [mode])

  const value = useMemo(() => ({ mode, toggle }), [mode, toggle])

  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>
}
