/**
 * @file 主题模式测试
 * @description 验证存储值解析（无值 / light / 脏值）、模式互切、读写往返与把模式同步到根元素的行为。
 */
import { describe, expect, it } from 'vitest'
import {
  applyThemeMode,
  DEFAULT_THEME_MODE,
  nextThemeMode,
  parseThemeMode,
  readThemeMode,
  saveThemeMode,
  THEME_STORAGE_KEY,
  type ThemeStorage,
} from './theme-mode'

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage & {
  values: Map<string, string>
} {
  const values = new Map(Object.entries(initial))
  return {
    values,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  }
}

describe('parseThemeMode', () => {
  it('没有保存过时按暗色处理', () => {
    expect(parseThemeMode(null)).toBe('dark')
    expect(parseThemeMode(undefined)).toBe('dark')
    expect(parseThemeMode('')).toBe(DEFAULT_THEME_MODE)
  })

  it('只有显式的 light 才是浅色，其它值一律退回暗色', () => {
    expect(parseThemeMode('light')).toBe('light')
    expect(parseThemeMode('dark')).toBe('dark')
    expect(parseThemeMode('LIGHT')).toBe('dark')
    expect(parseThemeMode('auto')).toBe('dark')
  })
})

describe('nextThemeMode', () => {
  it('在两种模式之间互换', () => {
    expect(nextThemeMode('dark')).toBe('light')
    expect(nextThemeMode('light')).toBe('dark')
  })
})

describe('读写主题模式', () => {
  it('没有存储时读取退回默认值', () => {
    expect(readThemeMode(undefined)).toBe('dark')
  })

  it('写入后可以读回', () => {
    const storage = memoryStorage()
    expect(saveThemeMode('light', storage)).toBe(true)
    expect(storage.values.get(THEME_STORAGE_KEY)).toBe('light')
    expect(readThemeMode(storage)).toBe('light')
  })

  it('存储里的脏值按暗色处理', () => {
    expect(readThemeMode(memoryStorage({ [THEME_STORAGE_KEY]: 'banana' }))).toBe('dark')
  })

  it('存储抛错时不阻塞界面', () => {
    const broken: ThemeStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readThemeMode(broken)).toBe('dark')
    expect(saveThemeMode('light', broken)).toBe(false)
  })
})

describe('applyThemeMode', () => {
  it('同时写入 data-theme 与原生配色方案', () => {
    const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> }
    applyThemeMode('dark', root as unknown as Pick<HTMLElement, 'dataset' | 'style'>)
    expect(root.dataset.theme).toBe('dark')
    expect(root.style.colorScheme).toBe('dark')

    applyThemeMode('light', root as unknown as Pick<HTMLElement, 'dataset' | 'style'>)
    expect(root.dataset.theme).toBe('light')
    expect(root.style.colorScheme).toBe('light')
  })
})
