/**
 * @file 顶部栏
 * @description 整合菜单控制、页签操作与功能快速访问。
 */
import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import { Button, Layout } from 'antd'
import { QuickJump } from './QuickJump'
import { PageTabsBar } from './PageTabsBar'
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
    </Layout.Header>
  )
}
