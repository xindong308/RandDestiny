/**
 * @file 重新生成设定图弹窗
 * @description 填写可选的修改意见后重新生成全部角色的设定图；本机生图耗时较长（每个角色数分钟），提交后由设定图面板轮询进度。
 */
import { PRODUCT_VIEW_MAX_NOTE } from '@knowframe/shared'
import { Input, Modal, Typography } from 'antd'
import { useState } from 'react'

interface RegenerateViewsModalProps {
  open: boolean
  submitting: boolean
  onSubmit: (note: string) => void
  onClose: () => void
}

export function RegenerateViewsModal({
  open,
  submitting,
  onSubmit,
  onClose,
}: RegenerateViewsModalProps): React.JSX.Element {
  const [note, setNote] = useState('')
  return (
    <Modal
      open={open}
      title="重新生成全部角色设定图"
      okText="开始生成"
      cancelText="取消"
      confirmLoading={submitting}
      destroyOnHidden
      afterClose={() => setNote('')}
      onOk={() => onSubmit(note.trim())}
      onCancel={onClose}
    >
      <Typography.Paragraph type="secondary">
        由本机 Agent
        逐个角色生成外观设定图（按角色人设画单人立绘），通常每个角色需要几分钟。完成后新图会自动选用，旧图保留在历史版本中，需要重新确认设定图。
      </Typography.Paragraph>
      <Input.TextArea
        rows={3}
        value={note}
        maxLength={PRODUCT_VIEW_MAX_NOTE}
        showCount
        placeholder="修改意见（可选），例如：林小满改为马尾发型，整体色调偏冷"
        onChange={event => setNote(event.target.value)}
      />
    </Modal>
  )
}
