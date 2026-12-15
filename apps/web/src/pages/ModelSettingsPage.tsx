/**
 * @file 模型设置页
 * @description 读取模型设置并处理加载、空数据与错误三种状态；数据到达后交给设置面板编辑，保存成功后按新的版本号重新挂载表单，保证乐观锁版本始终与已保存配置一致。
 */
import { Button, Empty, Result, Skeleton } from 'antd'
import { useModelSettings } from '@/features/model-settings/api/model-settings.api'
import { ModelSettingsPanel } from '@/features/model-settings/components/ModelSettingsPanel'
import { getErrorMessage } from '@/lib/request'

export function ModelSettingsPage(): React.JSX.Element {
  const { data, isLoading, error, refetch } = useModelSettings()

  const body = (): React.ReactNode => {
    if (isLoading)
      return (
        <div className="model-settings">
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      )
    if (error)
      return (
        <Result
          status="error"
          title={`读取模型设置失败：${getErrorMessage(error)}`}
          extra={<Button onClick={() => void refetch()}>重试</Button>}
        />
      )
    if (!data)
      return (
        <div className="model-settings">
          <Empty description="还没有读到模型设置，可能是后端尚未提供该接口。">
            <Button onClick={() => void refetch()}>重新读取</Button>
          </Empty>
        </div>
      )
    return <ModelSettingsPanel key={data.version} view={data} />
  }

  return <>{body()}</>
}
