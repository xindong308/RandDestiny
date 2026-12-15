/**
 * @file 应用导航配置
 * @description 定义短剧工作室的页面清单与侧栏菜单（短剧工作室、视频分析、模型设置），解析页签标题与菜单跳转地址，保留页签参数；供侧栏、页签栏与快速访问共用。生成视频与视频剪辑属于制作流程内部页，由工作室页内的流程导航进入。
 */
export const HOME_PATH = '/'
export const VIDEO_ANALYSIS_PATH = '/video-analysis'
export const VIDEO_PRODUCTION_PATH = '/video-production'
export const VIDEO_EDITING_PATH = '/video-editing'
export const MODEL_SETTINGS_PATH = '/settings/models'
/** 旧的视频工作室路径常量，现为短剧工作室首页的别名，供制作流程等既有跳转沿用 */
export const VIDEO_STUDIO_PATH = HOME_PATH

export interface PageDefinition {
  path: string
  title: string
}

export const PAGES: readonly PageDefinition[] = [
  { path: HOME_PATH, title: '短剧工作室' },
  { path: VIDEO_ANALYSIS_PATH, title: '视频分析' },
  { path: VIDEO_PRODUCTION_PATH, title: '生成视频' },
  { path: VIDEO_EDITING_PATH, title: '视频剪辑' },
  { path: MODEL_SETTINGS_PATH, title: '模型设置' },
]

/** 去掉结尾的斜杠后精确匹配页面；未知路径返回 undefined */
export function findPage(pathname: string): PageDefinition | undefined {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') || HOME_PATH : pathname
  return PAGES.find(page => page.path === normalized)
}

export type NavIconName = 'insight' | 'create' | 'settings'

export interface NavNode {
  key: string
  label: string
  icon?: NavIconName
  children?: NavNode[]
}

export const NAV_TREE: readonly NavNode[] = [
  { key: HOME_PATH, label: '短剧工作室', icon: 'create' },
  { key: VIDEO_ANALYSIS_PATH, label: '视频分析', icon: 'insight' },
  { key: MODEL_SETTINGS_PATH, label: '模型设置', icon: 'settings' },
]

/** 所有分组 key，菜单默认全部展开 */
export const NAV_GROUP_KEYS: readonly string[] = NAV_TREE.filter(node => node.children).map(
  node => node.key,
)

/** 当前地址对应的菜单叶子 */
export function navKeyFor(pathname: string, search: string): string | undefined {
  void search
  return findPage(pathname)?.path
}

/** 从根到 key 的节点路径，找不到时为空数组 */
export function navTrail(key: string, nodes: readonly NavNode[] = NAV_TREE): NavNode[] {
  for (const node of nodes) {
    if (node.key === key) return [node]
    const rest = node.children ? navTrail(key, node.children) : []
    if (rest.length > 0) return [node, ...rest]
  }
  return []
}

/** 选中 key 的所有上级分组，用于展开菜单 */
export function navAncestors(key: string): string[] {
  return navTrail(key)
    .slice(0, -1)
    .map(node => node.key)
}

/** 页签标题：菜单叶子名称或页面标题；未知地址返回 undefined */
export function pageTabLabel(url: string): string | undefined {
  const [pathname = url] = url.split('?')
  const key = navKeyFor(pathname, '')
  if (!key) return undefined
  return navTrail(key).at(-1)?.label ?? findPage(pathname)?.title
}

/** 菜单叶子 → 跳转地址：回到该页面页签保存的地址，没有页签时打开页面默认地址 */
export function navTarget(key: string, currentUrl: string | undefined): string {
  return currentUrl ?? key
}

export interface PageShortcut {
  key: string
  label: string
  group: string
}

const SHORTCUTS: PageShortcut[] = NAV_TREE.flatMap(root =>
  root.children
    ? root.children.map(({ key, label }) => ({ key, label, group: root.label }))
    : [{ key: root.key, label: root.label, group: '工作台' }],
)

export function findShortcuts(input: string): PageShortcut[] {
  const words = input.trim().toLowerCase().split(/\s+/)
  return SHORTCUTS.filter(({ key, label, group }) =>
    words.every(word => [group, label, key].join(' ').toLowerCase().includes(word)),
  )
}
