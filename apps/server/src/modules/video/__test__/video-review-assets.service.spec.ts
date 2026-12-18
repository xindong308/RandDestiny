/**
 * @file 视频生成前素材核验测试
 * @description 验证真实图像按角色送审、模拟模式的证据边界，以及图片缺失、快照变化、超限与外部响应异常时不会产生错误审核依据；调用失败时透出底层具体原因。
 */
import { VIDEO_MAX_IMAGE_BYTES, VIDEO_MAX_REFERENCE_IMAGES } from '@knowframe/shared'
import type { AnalyzeVideoInput } from '@integrations/agent/agent.port'
import { IntegrationError } from '@integrations/integration.error'
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import { sha256 } from '@utils/hash.util'
import { encodeSolidPng } from '@utils/image.util'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import { VideoReviewAssetsService } from '../studio/video-review-assets.service'
import { fakeConfig } from './video-studio.fakes'

const generation = { imageKey: 'private/product.png' } as VideoGenerationEntity
const pictures = [1, 2, 3, 4].map(i => encodeSolidPng(10, 5, [i, i, i]))
function ref(name: string, index: number) {
  return { key: `private/${name}.png`, extension: 'png' as const, sha256: sha256(pictures[index]!) }
}
const characterView = ref('lin-view', 1)
const assets = { firstFrame: ref('first', 2), references: [ref('extra', 3)] }

async function setup(mock = false) {
  const storage = new MockStorageAdapter()
  const keys = [
    generation.imageKey!,
    characterView.key,
    assets.firstFrame.key,
    assets.references[0]!.key,
  ]
  for (const [i, key] of keys.entries()) {
    await storage.put({ key, body: pictures[i]!, contentType: 'image/png' })
  }
  const analyzeVideo = jest.fn(async (_input: AnalyzeVideoInput) => ({
    output: {
      observations: ['蓝色正面', '背面缺标识', '仰拍', '轮廓模糊'],
      comparison: '需补铭牌特写',
    },
    engine: 'test',
    durationMs: 5,
  }))
  const service = new VideoReviewAssetsService(
    { confirmedCharacterViews: jest.fn(async () => ({ 林小满: characterView })) } as never,
    { analyzeVideo, engineOf: () => ({ id: mock ? 'mock' : 'test' }) } as never,
    storage,
    fakeConfig({ VIDEO_ANALYSIS_TIMEOUT_MS: 12345 }),
  )
  return { service, storage, analyzeVideo }
}

describe('VideoReviewAssetsService', () => {
  it('逐图提供证据，对应原图、角色设定图、首帧与补充参考图，不泄露存储位置', async () => {
    const { service, analyzeVideo } = await setup()
    const evidence = await service.describe(generation, assets, 'review-7')
    const input = analyzeVideo.mock.calls[0]![0]
    expect(input.idempotencyKey).toBe('review-7-visual')
    expect(input.timeoutMs).toBe(12345)
    expect(input.frames.map(frame => frame.bytes)).toEqual(pictures)
    expect(input.prompt).not.toContain('private/')
    expect(evidence).not.toContain('private/')
    expect(evidence).toContain('用户原图：蓝色正面')
    expect(evidence).toContain('角色「林小满」设定图：背面缺标识')
    expect(evidence).toContain('首帧图：仰拍')
    expect(evidence).toContain('参考图 1：轮廓模糊')
    expect(evidence).toContain('需补铭牌特写')
  })

  it('缺少可选图片时只列出角色设定图，模拟模式不捏造画面证据', async () => {
    const { service, analyzeVideo } = await setup(true)
    const evidence = await service.describe(
      { ...generation, imageKey: null },
      { references: [] },
      'id',
    )
    expect(evidence).toContain('模拟模式')
    expect(evidence).toContain('未分析画面内容')
    expect(evidence).toContain('角色「林小满」设定图')
    expect(evidence).not.toMatch(/用户原图|首帧图|参考图 1/)
    expect(analyzeVideo).not.toHaveBeenCalled()
  })

  it('找不到素材或读取前发现超限时不下载图片', async () => {
    const { service, storage } = await setup()
    const get = jest.spyOn(storage, 'get')
    jest
      .spyOn(storage, 'stat')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ size: VIDEO_MAX_IMAGE_BYTES + 1 })
    await expect(service.describe(generation, assets, 'id')).rejects.toThrow('用户原图缺失')
    await expect(service.describe(generation, assets, 'id')).rejects.toThrow('过大')
    await expect(
      service.describe(
        generation,
        { references: Array.from({ length: VIDEO_MAX_REFERENCE_IMAGES + 1 }, () => characterView) },
        'id',
      ),
    ).rejects.toThrow('数量上限')
    expect(get).not.toHaveBeenCalled()
  })

  it('存储内容与确认时哈希不一致，不能使用新图片替代旧快照审核', async () => {
    const { service, storage, analyzeVideo } = await setup()
    await storage.put({ key: characterView.key, body: pictures[0]!, contentType: 'image/png' })
    await expect(service.describe(generation, assets, 'id')).rejects.toThrow('设定图已变化')
    expect(analyzeVideo).not.toHaveBeenCalled()
  })

  it('未逐图返回、返回敏感位置均不产生证据；调用失败时透出底层原因', async () => {
    const { service, analyzeVideo } = await setup()
    analyzeVideo
      .mockResolvedValueOnce({
        output: { observations: ['仅一张'], comparison: '未知' },
        engine: 'test',
        durationMs: 0,
      })
      .mockResolvedValueOnce({
        output: {
          observations: ['1', '2', '3', '4'],
          comparison: 'https://x.test/?Signature=test',
        },
        engine: 'test',
        durationMs: 0,
      })
      .mockRejectedValueOnce(
        new IntegrationError('agent', '云端文本模型请求超时（12345ms）', true),
      )
    await expect(service.describe(generation, assets, 'id')).rejects.toThrow('分析结果不完整')
    await expect(service.describe(generation, assets, 'id')).rejects.toThrow('无关路径')
    await expect(service.describe(generation, assets, 'id')).rejects.toMatchObject({
      message: '云端文本模型请求超时（12345ms）',
      retryable: true,
    })
  })

  it('素材画面分析失败时透出底层具体原因，不再统一替换为固定文案', async () => {
    const { service, analyzeVideo } = await setup()
    const cases: Array<{ error: IntegrationError; expected: string }> = [
      {
        error: new IntegrationError(
          'agent',
          '尚未配置该环节使用的云端文本模型或模型密钥，请先到模型设置中完成配置',
          false,
        ),
        expected: '尚未配置该环节使用的云端文本模型或模型密钥',
      },
      {
        error: new IntegrationError('agent', '云端文本模型请求超时（12345ms）', true),
        expected: '云端文本模型请求超时',
      },
      {
        error: new IntegrationError(
          'agent',
          '无法连接云端文本模型：连接被拒绝（ECONNREFUSED 127.0.0.1:9999）',
          true,
        ),
        expected: '无法连接云端文本模型',
      },
      {
        error: new IntegrationError(
          'agent',
          '云端文本模型响应结构不符合预期：expected content',
          false,
        ),
        expected: '响应结构不符合预期',
      },
    ]
    for (const { error, expected } of cases) {
      analyzeVideo.mockRejectedValueOnce(error)
      await expect(service.describe(generation, assets, 'id')).rejects.toThrow(expected)
    }
  })
})
