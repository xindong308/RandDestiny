/**
 * @file 页面空态
 * @description 各页面无数据时统一的空态形态：标题、说明、一个主操作按钮与可选的下一步提示。
 *   只负责排版，不含业务逻辑；调用方决定是否套卡片外壳。
 */
import { Button, Empty, Flex, Typography } from 'antd'

interface PageEmptyProps {
  title: React.ReactNode
  description?: React.ReactNode
  /** 主操作文案，与 onAction 同时提供才显示按钮 */
  actionLabel?: string
  onAction?: () => void
  /** 下一步提示，例如先去哪个页面准备什么 */
  hint?: React.ReactNode
}

export function PageEmpty({
  title,
  description,
  actionLabel,
  onAction,
  hint,
}: PageEmptyProps): React.JSX.Element {
  return (
    <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={
        <Flex vertical gap={6} align="center">
          <Typography.Text strong>{title}</Typography.Text>
          {description && (
            <Typography.Text type="secondary" style={{ fontSize: 13, maxWidth: 520 }}>
              {description}
            </Typography.Text>
          )}
        </Flex>
      }
    >
      {actionLabel && onAction && (
        <Button type="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
      {hint && (
        <div style={{ marginTop: 12 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {hint}
          </Typography.Text>
        </div>
      )}
    </Empty>
  )
}
