/**
 * @file 自备剧本字段
 * @description 剧本来源为“我上传剧本”时的剧本文本域与「导入剧本文件」按钮：读取 .txt / .md 文本填入文本域，超过字数上限截断并提示。需放在 Form 内使用。
 */
import { FileTextOutlined } from '@ant-design/icons'
import { VIDEO_MAX_USER_SCRIPT } from '@knowframe/shared'
import { App, Button, Flex, Form, Input, Typography, Upload } from 'antd'
import { clampUserScript, decodeUserScript } from '../generation-form'

const SCRIPT_FILE_ACCEPT = '.txt,.md'

const SCRIPT_PLACEHOLDER = [
  '第一场 咖啡店 日',
  '林小满推门进来，看见陈默在擦杯子。',
  '林小满：你还在等我？',
].join('\n')

function readScriptFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const buffer = reader.result
      resolve(buffer instanceof ArrayBuffer ? decodeUserScript(new Uint8Array(buffer)) : '')
    }
    reader.onerror = () => reject(reader.error ?? new Error('读取剧本文件失败'))
    // 读字节自行解码：readAsText 固定按 UTF-8 解，GBK 剧本会变成乱码
    reader.readAsArrayBuffer(file)
  })
}

export function UserScriptField(): React.JSX.Element {
  const form = Form.useFormInstance()
  const { message } = App.useApp()

  const importFile = async (file: File): Promise<void> => {
    try {
      const { text, truncated } = clampUserScript(await readScriptFile(file))
      form.setFieldValue('userScript', text)
      if (truncated) {
        message.warning(
          `剧本超过 ${VIDEO_MAX_USER_SCRIPT} 字，已截断为前 ${VIDEO_MAX_USER_SCRIPT} 字`,
        )
      }
    } catch (error) {
      message.error(`导入剧本失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return (
    <>
      <Flex justify="space-between" align="center" gap={8} style={{ marginBottom: 8 }}>
        <Typography.Text strong>剧本</Typography.Text>
        <Upload
          accept={SCRIPT_FILE_ACCEPT}
          showUploadList={false}
          beforeUpload={file => {
            void importFile(file)
            return false
          }}
        >
          <Button size="small" icon={<FileTextOutlined />}>
            导入剧本文件
          </Button>
        </Upload>
      </Flex>
      <Form.Item name="userScript" extra="支持导入 .txt / .md 文件；剧本和参考图片至少提供一项。">
        <Input.TextArea
          showCount
          maxLength={VIDEO_MAX_USER_SCRIPT}
          autoSize={{ minRows: 10, maxRows: 20 }}
          placeholder={SCRIPT_PLACEHOLDER}
        />
      </Form.Item>
    </>
  )
}
