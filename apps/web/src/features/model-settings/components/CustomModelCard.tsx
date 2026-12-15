/**
 * @file 自定义大模型 API key 分区
 * @description 维护所有自定义模型共用的一把 API key：留空表示沿用已保存值，可勾选清空；接口只回传末四位。地址与模型名在「各环节 AI 引擎」分区就地下拉配置。
 */
import { CUSTOM_MODEL_API_KEY_MAX } from '@knowframe/shared'
import { Alert, Checkbox, Input, Typography } from 'antd'

interface CustomModelCardProps {
  apiKey: string
  clearApiKey: boolean
  savedKeyState: string
  hasApiKey: boolean
  onChangeKey: (apiKey: string) => void
  onChangeClear: (clear: boolean) => void
}

export function CustomModelCard({
  apiKey,
  clearApiKey,
  savedKeyState,
  hasApiKey,
  onChangeKey,
  onChangeClear,
}: CustomModelCardProps): React.JSX.Element {
  return (
    <section className="model-section">
      <div className="model-section-head">
        <span className="model-section-no">02</span>
        <span className="model-section-title">自定义大模型 API key</span>
        <span className="model-section-side">
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {savedKeyState}
          </Typography.Text>
        </span>
      </div>
      <div className="model-section-body">
        <div className="model-field">
          <span className="model-field-label">API key</span>
          <Input.Password
            aria-label="API key"
            placeholder="留空表示沿用已保存的密钥"
            maxLength={CUSTOM_MODEL_API_KEY_MAX}
            disabled={clearApiKey}
            value={apiKey}
            onChange={event => onChangeKey(event.target.value)}
          />
          <span className="model-field-extra">
            脚本生成与视频分析的自定义模型共用这把密钥；密钥只保存在服务端，读取接口只回传末四位。
          </span>
        </div>
        {hasApiKey && (
          <Checkbox checked={clearApiKey} onChange={event => onChangeClear(event.target.checked)}>
            清空已保存的密钥
          </Checkbox>
        )}
        {clearApiKey && (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 12 }}
            title="保存后将删除已保存的密钥，需要重新填写才能再次使用自定义模型。"
          />
        )}
      </div>
    </section>
  )
}
