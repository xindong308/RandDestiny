/**
 * @file 生成设定图弹窗
 * @description 为缺图角色或指定角色填写可选的修改意见后生成设定图；云端图像模型每个角色耗时较长，提交后由设定图面板轮询进度。
 */
import { PRODUCT_VIEW_MAX_NOTE } from '@knowframe/shared'
import { Input, Modal, Typography } from 'antd'
import { useState } from 'react'

interface RegenerateViewsModalProps {
  open: boolean
  title: string
  submitting: boolean
  onSubmit: (note: string) => void
  onClose: () => void
}

export function RegenerateViewsModal({
  open,
  title,
  submitting,
  onSubmit,
  onClose,
}: RegenerateViewsModalProps): React.JSX.Element {
  const [note, setNote] = useState('')
  return (
    <Modal
      open={open}
      title={title}
      okText="开始生成"
      cancelText="取消"
      confirmLoading={submitting}
      destroyOnHidden
      afterClose={() => setNote('')}
      onOk={() => onSubmit(note.trim())}
      onCancel={onClose}
    >
      <Typography.Paragraph type="secondary">
        由模型设置中的图像模型按角色人设画单人设定图，通常每个角色需要几分钟。完成后新图会自动选用，旧图保留在历史版本中，需要重新确认设定图。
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
