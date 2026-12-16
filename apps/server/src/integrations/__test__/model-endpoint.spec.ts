/**
 * @file 模型端点解析测试
 * @description 覆盖 base 模式按格式拼接标准路径、完整 URL 模式原样使用、根地址反推、模型列表地址与图像编辑地址；纯函数，不发网络请求。
 */
import { ModelApiFormat, ModelEndpointMode } from '@knowframe/shared'
import {
  imageEditUrl,
  imageText2ImageUrl,
  modelApiRoot,
  modelListUrl,
  modelRequestUrl,
} from '../model-endpoint'

const base = (apiFormat: ModelApiFormat, endpoint: string) => ({
  apiFormat,
  endpoint,
  endpointMode: ModelEndpointMode.BASE,
})

describe('modelRequestUrl', () => {
  it('base 模式按格式拼接标准路径', () => {
    expect(modelRequestUrl(base(ModelApiFormat.OPENAI_CHAT, 'https://api.openai.com/v1'))).toBe(
      'https://api.openai.com/v1/chat/completions',
    )
    expect(modelRequestUrl(base(ModelApiFormat.OPENAI_IMAGES, 'https://api.openai.com/v1/'))).toBe(
      'https://api.openai.com/v1/images/generations',
    )
    expect(modelRequestUrl(base(ModelApiFormat.DASHSCOPE_VIDEO, 'https://dashscope.aliyuncs.com'))).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
    )
  })

  it('base 已写到 /api/v1 时不重复拼接', () => {
    expect(
      modelRequestUrl(base(ModelApiFormat.DASHSCOPE_VIDEO, 'https://dashscope.aliyuncs.com/api/v1')),
    ).toBe('https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis')
  })

  it('完整 URL 模式原样使用，不再拼接', () => {
    expect(
      modelRequestUrl({
        apiFormat: ModelApiFormat.OPENAI_CHAT,
        endpoint: 'https://llm.example.com/custom/chat',
        endpointMode: ModelEndpointMode.FULL,
      }),
    ).toBe('https://llm.example.com/custom/chat')
  })
})

describe('modelApiRoot', () => {
  it('去掉已知服务路径与末尾 /api/v1', () => {
    expect(
      modelApiRoot({
        apiFormat: ModelApiFormat.OPENAI_CHAT,
        endpoint: 'https://api.openai.com/v1/chat/completions',
        endpointMode: ModelEndpointMode.FULL,
      }),
    ).toBe('https://api.openai.com/v1')
    expect(modelApiRoot(base(ModelApiFormat.DASHSCOPE_VIDEO, 'https://dashscope.aliyuncs.com/api/v1'))).toBe(
      'https://dashscope.aliyuncs.com',
    )
  })
})

describe('modelListUrl', () => {
  it('OpenAI 系用根地址的 /models，DashScope 系用兼容模式', () => {
    expect(modelListUrl(base(ModelApiFormat.OPENAI_IMAGES, 'https://api.openai.com/v1'))).toBe(
      'https://api.openai.com/v1/models',
    )
    expect(modelListUrl(base(ModelApiFormat.DASHSCOPE_IMAGE, 'https://dashscope.aliyuncs.com'))).toBe(
      'https://dashscope.aliyuncs.com/compatible-mode/v1/models',
    )
  })

  it('基址已包含兼容模式前缀时不重复拼接', () => {
    for (const endpoint of [
      'https://dashscope.aliyuncs.com/compatible-mode/v1',
      'https://dashscope.aliyuncs.com/compatible-mode/v1/',
    ])
      expect(modelListUrl(base(ModelApiFormat.OPENAI_CHAT, endpoint))).toBe(
        'https://dashscope.aliyuncs.com/compatible-mode/v1/models',
      )
  })
})

describe('imageText2ImageUrl', () => {
  it('DashScope 图像无参考图时走文生图端点', () => {
    expect(
      imageText2ImageUrl(base(ModelApiFormat.DASHSCOPE_IMAGE, 'https://dashscope.aliyuncs.com')),
    ).toBe('https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis')
  })

  it('OpenAI 图像沿用生成地址', () => {
    expect(imageText2ImageUrl(base(ModelApiFormat.OPENAI_IMAGES, 'https://api.openai.com/v1'))).toBe(
      'https://api.openai.com/v1/images/generations',
    )
  })
})

describe('imageEditUrl', () => {
  it('以生成地址为基准替换为 /images/edits', () => {
    expect(imageEditUrl(base(ModelApiFormat.OPENAI_IMAGES, 'https://api.openai.com/v1'))).toBe(
      'https://api.openai.com/v1/images/edits',
    )
  })

  it('自定义完整地址无法匹配时退回厂商 origin 的 /images/edits', () => {
    expect(
      imageEditUrl({
        apiFormat: ModelApiFormat.OPENAI_IMAGES,
        endpoint: 'https://llm.example.com/custom/generate',
        endpointMode: ModelEndpointMode.FULL,
      }),
    ).toBe('https://llm.example.com/images/edits')
  })
})
