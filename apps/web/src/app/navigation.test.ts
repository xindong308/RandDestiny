/**
 * @file 应用导航配置测试
 * @description 覆盖页面匹配、按地址计算选中菜单、菜单结构、页签标题、菜单跳转地址与旧路径别名。
 */
import { describe, expect, it } from 'vitest'
import {
  findPage,
  findShortcuts,
  HOME_PATH,
  MODEL_SETTINGS_PATH,
  NAV_GROUP_KEYS,
  NAV_TREE,
  navAncestors,
  navKeyFor,
  navTarget,
  navTrail,
  pageTabLabel,
  PAGES,
  VIDEO_ANALYSIS_PATH,
  VIDEO_EDITING_PATH,
  VIDEO_PRODUCTION_PATH,
  VIDEO_STUDIO_PATH,
} from './navigation'

describe('navigation', () => {
  it('页面按路径精确匹配，忽略结尾斜杠', () => {
    expect(findPage('/')?.title).toBe('短剧工作室')
    expect(findPage('/video-analysis')?.title).toBe('视频分析')
    expect(findPage('/video-production/')?.title).toBe('生成视频')
    expect(findPage('/video-editing')?.title).toBe('视频剪辑')
    expect(findPage('/settings/models')?.title).toBe('模型设置')
    expect(findPage('/settings/models/')?.title).toBe('模型设置')
    expect(findPage('/video-editing/abc')).toBeUndefined()
    expect(findPage('/nope')).toBeUndefined()
  })

  it('旧的视频工作室路径常量是短剧工作室首页的别名', () => {
    expect(VIDEO_STUDIO_PATH).toBe(HOME_PATH)
    expect(findPage(VIDEO_STUDIO_PATH)?.title).toBe('短剧工作室')
  })

  it('菜单为三个带图标的一级节点', () => {
    expect(NAV_TREE.map(node => node.label)).toEqual(['短剧工作室', '视频分析', '模型设置'])
    expect(NAV_TREE.map(node => node.icon)).toEqual(['create', 'insight', 'settings'])
    expect(NAV_TREE.map(node => node.key)).toEqual([
      HOME_PATH,
      VIDEO_ANALYSIS_PATH,
      MODEL_SETTINGS_PATH,
    ])
    expect(NAV_GROUP_KEYS).toEqual([])
    expect(PAGES.map(page => page.path)).toEqual([
      HOME_PATH,
      VIDEO_ANALYSIS_PATH,
      VIDEO_PRODUCTION_PATH,
      VIDEO_EDITING_PATH,
      MODEL_SETTINGS_PATH,
    ])
  })

  it('navKeyFor 返回页面路径，未知路径返回 undefined', () => {
    expect(navKeyFor('/', '?tab=generate')).toBe(HOME_PATH)
    expect(navKeyFor('/video-analysis', '')).toBe(VIDEO_ANALYSIS_PATH)
    expect(navKeyFor('/nope', '')).toBeUndefined()
  })

  it('上级分组与菜单路径', () => {
    expect(navTrail(HOME_PATH).map(node => node.label)).toEqual(['短剧工作室'])
    expect(navAncestors(HOME_PATH)).toEqual([])
    expect(navTrail('/missing')).toEqual([])
  })

  it('页签标题：已知页面显示页面名称，未知地址返回 undefined', () => {
    expect(pageTabLabel('/?tab=generate&generation=g1')).toBe('短剧工作室')
    expect(pageTabLabel('/video-analysis?analysis=a1')).toBe('视频分析')
    expect(pageTabLabel('/nope')).toBeUndefined()
  })

  it('navTarget 回到页签保存的地址，没有页签时打开页面默认地址', () => {
    expect(navTarget(HOME_PATH, '/?tab=publish&render=r1')).toBe('/?tab=publish&render=r1')
    expect(navTarget(VIDEO_ANALYSIS_PATH, undefined)).toBe(VIDEO_ANALYSIS_PATH)
  })

  it('快速访问覆盖菜单项', () => {
    expect(findShortcuts('视频 分析').map(item => item.key)).toEqual([VIDEO_ANALYSIS_PATH])
    expect(findShortcuts('工作室')).toEqual([
      { key: HOME_PATH, label: '短剧工作室', group: '工作台' },
    ])
    expect(findShortcuts('找不到')).toEqual([])
  })
})
