/**
 * @file 新增镜头模型弹窗
 * @description 收集自定义镜头模型的标识、展示名与支持的画质，按共享 schema 校验格式与唯一性后交给页面加入目录；只编辑当前表单，不直接请求接口。
 */
import { App, Checkbox, Form, Input, Modal, Typography } from 'antd'
import {
  type VideoClipModelEntryInput,
  VideoClipModelEntrySchema,
  VideoClipResolution,
} from '@knowframe/shared'

interface ClipModelDraft {
  id: string
  label: string
  resolutions: VideoClipResolution[]
}

interface AddClipModelModalProps {
  open: boolean
  /** 目录里已有的标识，用于拒绝重复 */
  existingIds: readonly string[]
  onSubmit: (entry: VideoClipModelEntryInput) => void
  onClose: () => void
}

const RESOLUTION_OPTIONS = Object.values(VideoClipResolution).map(value => ({
  label: value,
  value,
}))

export function AddClipModelModal({
  open,
  existingIds,
  onSubmit,
  onClose,
}: AddClipModelModalProps): React.JSX.Element {
  const { message } = App.useApp()
  const [form] = Form.useForm<ClipModelDraft>()

  const submit = (draft: ClipModelDraft): void => {
    const parsed = VideoClipModelEntrySchema.safeParse({
      id: draft.id.trim(),
      label: draft.label.trim(),
      resolutions: draft.resolutions,
    })
    if (!parsed.success) {
      message.error(parsed.error.issues[0]?.message ?? '请检查填写内容')
      return
    }
    if (existingIds.includes(parsed.data.id)) {
      message.error(`模型标识「${parsed.data.id}」已存在`)
      return
    }
    onSubmit(parsed.data)
    form.resetFields()
  }

  return (
    <Modal
      open={open}
      title="新增镜头模型"
      okText="添加"
      cancelText="取消"
      onOk={() => form.submit()}
      onCancel={() => {
        form.resetFields()
        onClose()
      }}
    >
      <Form<ClipModelDraft>
        form={form}
        layout="vertical"
        initialValues={{ resolutions: [VideoClipResolution.P720] }}
        onFinish={submit}
      >
        <Form.Item
          name="id"
          label="模型标识"
          extra="小写字母、数字与连字符，须与服务端 ComfyUI 工作流里的模型标识一致。"
          rules={[{ required: true, message: '请填写模型标识' }]}
        >
          <Input aria-label="模型标识" placeholder="wan-fast" />
        </Form.Item>
        <Form.Item
          name="label"
          label="展示名"
          rules={[{ required: true, message: '请填写展示名' }]}
        >
          <Input aria-label="展示名" placeholder="万相快速版" />
        </Form.Item>
        <Form.Item
          name="resolutions"
          label="支持的画质"
          rules={[{ required: true, type: 'array', min: 1, message: '至少选择一个画质' }]}
        >
          <Checkbox.Group options={RESOLUTION_OPTIONS} />
        </Form.Item>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          目录只负责提供选项与校验；实际能否生成取决于服务端的 ComfyUI 工作流。
        </Typography.Text>
      </Form>
    </Modal>
  )
}
