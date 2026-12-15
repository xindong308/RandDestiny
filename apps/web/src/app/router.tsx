/**
 * @file 路由表
 * @description 所有路径都交给应用布局：布局按导航配置把已知页面（短剧工作室、视频分析、生成视频、视频剪辑）放进页签并缓存，未知路径显示 404。
 */
import { createBrowserRouter } from 'react-router'
import { AppLayout } from './AppLayout'

export const router = createBrowserRouter([{ path: '*', element: <AppLayout /> }])
