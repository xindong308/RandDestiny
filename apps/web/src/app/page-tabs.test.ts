/**
 * @file 页签状态测试
 * @description 覆盖打开与切换页签、超过上限时关闭最久没用的、首页不可关闭、关闭后切换目标、刷新与存储读写。
 */
import { describe, expect, it } from 'vitest'
import {
  closeAllPageTabs,
  closeOtherPageTabs,
  closePageTab,
  initialPageTabs,
  openPageTab,
  parseStoredPageTabs,
  refreshPageTab,
  serializePageTabs,
  tabAfterClose,
} from './page-tabs'

const paths = (tabs: { path: string }[]) => tabs.map(tab => tab.path)

const ANALYSIS = '/video-analysis'
const PRODUCTION = '/video-production'

describe('page-tabs', () => {
  it('打开新页面追加页签，再次打开只更新地址并保留其他页签对象', () => {
    let tabs = openPageTab(initialPageTabs(), ANALYSIS, `${ANALYSIS}?analysis=a1`, 1)
    tabs = openPageTab(tabs, PRODUCTION, PRODUCTION, 2)
    const production = tabs[2]
    tabs = openPageTab(tabs, ANALYSIS, `${ANALYSIS}?analysis=a2`, 3)
    expect(paths(tabs)).toEqual(['/', ANALYSIS, PRODUCTION])
    expect(tabs[1]).toMatchObject({ url: `${ANALYSIS}?analysis=a2`, lastActiveAt: 3 })
    expect(tabs[2]).toBe(production)
  })

  it('超过上限时关闭最久没用的页签，首页和刚打开的保留', () => {
    let tabs = initialPageTabs()
    tabs = openPageTab(tabs, ANALYSIS, ANALYSIS, 1, 3)
    tabs = openPageTab(tabs, PRODUCTION, PRODUCTION, 2, 3)
    tabs = openPageTab(tabs, ANALYSIS, ANALYSIS, 3, 3)
    tabs = openPageTab(tabs, '/video-editing', '/video-editing', 4, 3)
    expect(paths(tabs)).toEqual(['/', ANALYSIS, '/video-editing'])
  })

  it('首页不能关闭；关闭其他与关闭全部都保留首页', () => {
    let tabs = openPageTab(initialPageTabs(), ANALYSIS, ANALYSIS, 1)
    tabs = openPageTab(tabs, PRODUCTION, PRODUCTION, 2)
    expect(paths(closePageTab(tabs, '/'))).toEqual(['/', ANALYSIS, PRODUCTION])
    expect(paths(closePageTab(tabs, ANALYSIS))).toEqual(['/', PRODUCTION])
    expect(paths(closeOtherPageTabs(tabs, PRODUCTION))).toEqual(['/', PRODUCTION])
    expect(paths(closeAllPageTabs(tabs))).toEqual(['/'])
  })

  it('关闭后优先切到右侧页签，没有时切到左侧', () => {
    let tabs = openPageTab(initialPageTabs(), ANALYSIS, ANALYSIS, 1)
    tabs = openPageTab(tabs, PRODUCTION, PRODUCTION, 2)
    expect(tabAfterClose(tabs, ANALYSIS)?.path).toBe(PRODUCTION)
    expect(tabAfterClose(tabs, PRODUCTION)?.path).toBe(ANALYSIS)
    expect(tabAfterClose(tabs, '/missing')).toBeUndefined()
  })

  it('刷新只给目标页签的版本号加一', () => {
    const tabs = openPageTab(initialPageTabs(), ANALYSIS, ANALYSIS, 1)
    const refreshed = refreshPageTab(tabs, ANALYSIS)
    expect(refreshed[1]?.version).toBe(1)
    expect(refreshed[0]).toBe(tabs[0])
  })

  it('存储读写：丢弃未知页面、地址不一致与重复的页签，损坏时只剩首页', () => {
    const tabs = openPageTab(initialPageTabs(), ANALYSIS, `${ANALYSIS}?analysis=a1`, 5)
    expect(parseStoredPageTabs(serializePageTabs(tabs))).toEqual([
      { path: '/', url: '/', version: 0, lastActiveAt: 0 },
      { path: ANALYSIS, url: `${ANALYSIS}?analysis=a1`, version: 0, lastActiveAt: 5 },
    ])
    const dirty = JSON.stringify([
      { path: '/nope', url: '/nope', lastActiveAt: 1 },
      { path: ANALYSIS, url: PRODUCTION, lastActiveAt: 1 },
      { path: PRODUCTION, url: PRODUCTION, lastActiveAt: 1 },
      { path: PRODUCTION, url: PRODUCTION, lastActiveAt: 2 },
    ])
    expect(paths(parseStoredPageTabs(dirty))).toEqual(['/', PRODUCTION])
    expect(paths(parseStoredPageTabs('{bad'))).toEqual(['/'])
    expect(paths(parseStoredPageTabs(null))).toEqual(['/'])
  })
})
