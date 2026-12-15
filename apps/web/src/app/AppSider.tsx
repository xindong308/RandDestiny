/**
 * @file 左侧菜单
 * @description 按导航配置展示图标和可收起的菜单，保留页签参数，窄屏选择页面后关闭导航。
 */
import { RadarChartOutlined, SettingOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { Layout, Menu, type MenuProps, Typography } from 'antd'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  findPage,
  NAV_GROUP_KEYS,
  NAV_TREE,
  navAncestors,
  type NavIconName,
  navKeyFor,
  type NavNode,
  navTarget,
} from './navigation'

const ICONS: Record<NavIconName, React.ReactNode> = {
  create: <VideoCameraOutlined />,
  insight: <RadarChartOutlined />,
  settings: <SettingOutlined />,
}

type MenuItems = NonNullable<MenuProps['items']>

function toMenuItems(nodes: readonly NavNode[]): MenuItems {
  return nodes.map(node => ({
    key: node.key,
    icon: node.icon ? ICONS[node.icon] : undefined,
    label: node.label,
    ...(node.children ? { children: toMenuItems(node.children) } : {}),
  }))
}

interface AppSiderProps {
  onNavigate?: () => void
  collapsed: boolean
  urlOf: (path: string) => string | undefined
}

export function AppSider({ collapsed, urlOf, onNavigate }: AppSiderProps): React.JSX.Element {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const selectedKey = navKeyFor(pathname, search)
  const [openKeys, setOpenKeys] = useState<string[]>(() => [...NAV_GROUP_KEYS])
  const [openedFor, setOpenedFor] = useState(selectedKey)

  // 地址变化时展开新选中项的上级分组，保留用户手动展开的其他分组
  if (openedFor !== selectedKey) {
    setOpenedFor(selectedKey)
    const ancestors = navAncestors(selectedKey ?? '')
    if (ancestors.some(key => !openKeys.includes(key))) {
      setOpenKeys(previous => [...new Set([...previous, ...ancestors])])
    }
  }

  const openProps: Pick<MenuProps, 'openKeys' | 'onOpenChange'> = collapsed
    ? {}
    : { openKeys, onOpenChange: setOpenKeys }

  return (
    <Layout.Sider
      width={216}
      collapsedWidth={68}
      collapsed={collapsed}
      trigger={null}
      theme="light"
      className="app-sider"
    >
      <div className="app-logo">
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill="#255ee8" />
          <path d="M8 7h4v18H8zM21 7h5l-8 9 8 9h-5l-8-9z" fill="white" />
          <path d="M20 16l5-5v10z" fill="#75e6cd" />
        </svg>
        {!collapsed && <Typography.Text className="app-logo-text">KnowFrame</Typography.Text>}
      </div>
      <Menu
        inlineIndent={14}
        mode="inline"
        selectedKeys={selectedKey ? [selectedKey] : []}
        items={toMenuItems(NAV_TREE)}
        onClick={({ key }) => {
          const path = key.split('?')[0] ?? key
          const page = findPage(path)
          if (page) {
            void navigate(navTarget(key, urlOf(page.path)))
            onNavigate?.()
          }
        }}
        {...openProps}
      />
    </Layout.Sider>
  )
}
