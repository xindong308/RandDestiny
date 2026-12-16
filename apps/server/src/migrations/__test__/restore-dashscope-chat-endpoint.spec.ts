/**
 * @file 百炼文本模型端点修正迁移测试
 * @description 验证只修正主机为百炼且缺少兼容模式前缀的文本模型、已是新结构的地址不变、无法修正时返回 null，以及回滚只移除追加的前缀。
 */
import {
  removeDashscopeChatEndpoint,
  restoreDashscopeChatEndpoint,
} from '@utils/model-settings-payload.util'

const payloadOf = (endpoint: string) => ({
  models: [
    {
      id: 'qwen3',
      label: 'Qwen3',
      kind: 'llm',
      model: 'qwen-max',
      apiFormat: 'openai-chat-completions',
      endpoint,
      endpointMode: 'base',
    },
  ],
  defaults: {},
})

describe('restoreDashscopeChatEndpoint', () => {
  it('补齐百炼缺失的兼容模式前缀', () => {
    const fixed = restoreDashscopeChatEndpoint(payloadOf('https://dashscope.aliyuncs.com/'))
    const model = (fixed?.payload.models as Record<string, unknown>[])[0]
    expect(fixed?.changed).toBe(1)
    expect(model?.endpoint).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1')
  })

  it('已包含兼容模式前缀或其他厂商的地址保持不变', () => {
    expect(
      restoreDashscopeChatEndpoint(
        payloadOf('https://dashscope.aliyuncs.com/compatible-mode/v1'),
      ),
    ).toBeNull()
    expect(restoreDashscopeChatEndpoint(payloadOf('https://api.openai.com/v1'))).toBeNull()
  })

  it('非文本模型不会被修正', () => {
    const payload = payloadOf('https://dashscope.aliyuncs.com')
    const models = payload.models as Record<string, unknown>[]
    models[0] = { ...models[0], apiFormat: 'dashscope-video' }
    expect(restoreDashscopeChatEndpoint(payload)).toBeNull()
  })
})

describe('removeDashscopeChatEndpoint', () => {
  it('回滚时只移除追加的兼容模式前缀', () => {
    const reverted = removeDashscopeChatEndpoint(
      payloadOf('https://dashscope.aliyuncs.com/compatible-mode/v1'),
    )
    const model = (reverted?.payload.models as Record<string, unknown>[])[0]
    expect(model?.endpoint).toBe('https://dashscope.aliyuncs.com')
  })
})
