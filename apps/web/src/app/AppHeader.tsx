/**
 * @file 顶部栏
 * @description 整合菜单控制、页签操作、功能快速访问与暗色 / 浅色主题切换。
 */
import { MenuFoldOutlined, MenuUnfoldOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons'
import { Button, Layout, Tooltip } from 'antd'
import { QuickJump } from './QuickJump'
import { PageTabsBar } from './PageTabsBar'
import { useThemeMode } from './theme-mode-context'
import type { PageTabsController } from './usePageTabs'

interface AppHeaderProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  tabs: PageTabsController
}

export function AppHeader({
  collapsed,
  onToggleCollapsed,
  tabs,
}: AppHeaderProps): React.JSX.Element {
  const { mode, toggle } = useThemeMode()
  const switchLabel = mode === 'dark' ? '切换到浅色主题' : '切换到暗色主题'

  return (
    <Layout.Header className="app-header">
      <Button
        type="text"
        icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
        aria-label={collapsed ? '展开菜单' : '收起菜单'}
        onClick={onToggleCollapsed}
      />
      <PageTabsBar controller={tabs} />
      <QuickJump urlOf={tabs.urlOf} />
      <Tooltip title={switchLabel}>
        <Button
          type="text"
          className="theme-toggle"
          aria-label={switchLabel}
          aria-pressed={mode === 'dark'}
          icon={mode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
          onClick={toggle}
        />
      </Tooltip>
    </Layout.Header>
  )
}
