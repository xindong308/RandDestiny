/**
 * @file 主题模式
 * @description 读写本机保存的界面主题（默认暗色），并把模式同步到 <html> 的 data-theme 与原生配色方案。
 *   apps/web/index.html 的首屏内联脚本使用同一个存储键与同一条「非 light 即 dark」规则；改这里必须同步那段脚本。
 *   读取与写入都允许传入替身存储，便于在 node 环境下的单元测试中验证。
 */

export type ThemeMode = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'kf-theme'

export const DEFAULT_THEME_MODE: ThemeMode = 'dark'

export interface ThemeStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

/** 只认显式的 light，其余（无值、空串、脏值）都按默认的暗色处理 */
export function parseThemeMode(raw: string | null | undefined): ThemeMode {
  return raw === 'light' ? 'light' : DEFAULT_THEME_MODE
}

export function nextThemeMode(mode: ThemeMode): ThemeMode {
  return mode === 'dark' ? 'light' : 'dark'
}

/** 隐私模式禁用存储时读取会抛错，此时退回默认值，不影响界面可用 */
export function readThemeMode(storage: ThemeStorage | undefined = browserStorage()): ThemeMode {
  if (!storage) return DEFAULT_THEME_MODE
  try {
    return parseThemeMode(storage.getItem(THEME_STORAGE_KEY))
  } catch {
    return DEFAULT_THEME_MODE
  }
}

/** 返回是否写入成功；存不下时本次会话仍按内存中的选择渲染 */
export function saveThemeMode(
  mode: ThemeMode,
  storage: ThemeStorage | undefined = browserStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(THEME_STORAGE_KEY, mode)
    return true
  } catch {
    return false
  }
}

/** data-theme 供样式选择器使用，color-scheme 让滚动条与原生控件跟随模式 */
export function applyThemeMode(
  mode: ThemeMode,
  root: Pick<HTMLElement, 'dataset' | 'style'>,
): void {
  root.dataset.theme = mode
  root.style.colorScheme = mode
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}
