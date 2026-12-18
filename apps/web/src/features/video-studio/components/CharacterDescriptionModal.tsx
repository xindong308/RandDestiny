/**
 * @file 角色形象描述弹窗
 * @description 展示单个剧情角色由脚本产出的人设描述（persona）并提供复制；无描述时明确提示未填写，不展示空白。复制失败时保留可选中文本，供用户手动选择复制。不负责描述的生产与编辑。
 */
import { CopyOutlined } from '@ant-design/icons'
import { App, Button, Empty, Flex, Modal, Typography } from 'antd'
import { useState } from 'react'
import { copyText } from '@/lib/clipboard'
import { hasPersona } from '../product-views'

export function CharacterDescriptionModal({
  characterName,
  persona,
  open,
  onClose,
}: {
  characterName: string
  persona: string
  open: boolean
  onClose: () => void
}): React.JSX.Element {
  const { message } = App.useApp()
  const [copying, setCopying] = useState(false)
  const filled = hasPersona(persona)

  const handleCopy = async (): Promise<void> => {
    setCopying(true)
    const ok = await copyText(persona)
    setCopying(false)
    if (ok) message.success('已复制')
    else message.warning('复制失败，请手动选中描述文本复制')
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={`角色「${characterName}」形象描述`}
      footer={
        filled ? (
          <Flex gap={8} justify="flex-end">
            <Button type="primary" icon={<CopyOutlined />} loading={copying} onClick={handleCopy}>
              复制
            </Button>
            <Button onClick={onClose}>关闭</Button>
          </Flex>
        ) : (
          <Button onClick={onClose}>关闭</Button>
        )
      }
    >
      {filled ? (
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', userSelect: 'text', marginBottom: 0 }}>
          {persona}
        </Typography.Paragraph>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未填写形象描述" />
      )}
    </Modal>
  )
}