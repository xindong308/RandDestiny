/**
 * @file 镜头模型能力校验测试
 * @description 验证提交渲染前按视频模型声明的画质与时长校验，以及参考图上限裁剪与未配置模型的错误；不连接数据库与厂商服务。
 */
import {
  ErrorCode,
  ModelApiFormat,
  ModelEndpointMode,
  VideoClipGuideMode,
  VideoClipSplitMode,
} from '@knowframe/shared'
import type { VideoModelConfig } from '@integrations/model-runtime.port'
import { VideoClipService } from '../clips/video-clip.service'
import type { VideoClipEntity } from '../entities/video-clip.entity'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import {
  describeClipDurationProblem,
  describeClipSpecProblem,
  limitClipReferences,
} from '../settings/clip-model-catalog'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import type { ModelSettingsRecord } from '../settings/model-settings.repository'
import { defaultModelSettings } from '../settings/model-settings.repository'
import { fakeConfig, InMemoryRepository } from './video-studio.fakes'

const MODEL: VideoModelConfig = {
  apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
  endpoint: 'https://dashscope.aliyuncs.com',
  endpointMode: ModelEndpointMode.BASE,
  apiKey: 'sk-test',
  id: 'wan-r2v',
  label: '万相参考生视频',
  model: 'wan2.7-r2v',
  resolutions: ['720P'],
  maxDurationSec: 15,
  maxReferenceImages: 2,
  supportsFirstFrame: true,
  supportsAudio: false,
}

const savedRecord = (): ModelSettingsRecord => ({
  settings: {
    ...defaultModelSettings(),
    models: [
      {
        id: MODEL.id,
        label: MODEL.label,
        kind: 'video',
        model: MODEL.model,
        apiFormat: ModelApiFormat.DASHSCOPE_VIDEO,
        endpoint: 'https://dashscope.aliyuncs.com',
        endpointMode: ModelEndpointMode.BASE,
        resolutions: ['720P'],
        maxDurationSec: 15,
        maxReferenceImages: 2,
        supportsFirstFrame: true,
        supportsAudio: false,
      },
    ],
    defaults: {
      ...defaultModelSettings().defaults,
      'clip-generation': MODEL.id,
    },
  },
  modelKeys: { [MODEL.id]: 'sk-test' },
  version: 1,
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
})

const generationOf = (overrides: Partial<VideoGenerationEntity> = {}): VideoGenerationEntity =>
  ({
    id: '11111111-1111-4111-8111-111111111111',
    shots: [{ startSec: 0, endSec: 3, visual: '水杯近景', caption: '字幕' }],
    videoPrompt: '写实产品镜头',
    negativePrompt: null,
    aspectRatio: '9:16',
    clipSplitMode: VideoClipSplitMode.PER_SHOT,
    clipGuideMode: VideoClipGuideMode.REFERENCE,
    clipAudio: false,
    clipModel: null,
    clipResolution: null,
    ...overrides,
  }) as VideoGenerationEntity

const serviceOf = (record: ModelSettingsRecord = savedRecord()): VideoClipService =>
  new VideoClipService(
    new InMemoryRepository<VideoClipEntity>() as never,
    { engine: { id: 'dashscope', label: 'Wan' }, prepare: jest.fn() } as never,
    {} as never,
    new ModelRuntimeConfig({ load: async () => record } as never),
    fakeConfig({}),
  )

describe('describeClipSpecProblem', () => {
  it('画质被支持时放行', () => {
    expect(describeClipSpecProblem({ model: MODEL, resolution: '720P' })).toBeNull()
  })

  it('画质不被该模型支持时列出可选画质', () => {
    expect(describeClipSpecProblem({ model: MODEL, resolution: '1080P' })).toBe(
      '视频模型 万相参考生视频（wan-r2v）不支持 1080P 画质，可选：720P',
    )
  })

  it('时长超过模型上限时给出可读原因', () => {
    expect(describeClipDurationProblem(MODEL, 20)).toContain('最多生成 15 秒')
    expect(describeClipDurationProblem(MODEL, 50)).toContain('45 秒')
  })
})

describe('limitClipReferences', () => {
  it('超过上限时保留前 N 张参考图', () => {
    const ref = (key: string) => ({ key, sha256: 'a'.repeat(64), extension: 'png' as const })
    const input = {
      description: '镜头',
      durationSec: 3,
      aspectRatio: '9:16' as const,
      references: [ref('a'), ref('b'), ref('c')],
    }
    expect(limitClipReferences(input, 2).references).toEqual([ref('a'), ref('b')])
  })
})

describe('VideoClipService.validateRender 的能力校验', () => {
  it('模型不存在时返回 MODEL_NOT_CONFIGURED', async () => {
    await expect(
      serviceOf().validateRender(generationOf({ clipModel: 'missing-model' }), []),
    ).rejects.toMatchObject({ errorCode: ErrorCode.MODEL_NOT_CONFIGURED })
  })

  it('画质不被模型支持时返回 400 校验错误并说明原因', async () => {
    await expect(
      serviceOf().validateRender(generationOf({ clipResolution: '1080P' }), []),
    ).rejects.toMatchObject({
      errorCode: ErrorCode.VALIDATION_FAILED,
      status: 400,
      message: expect.stringContaining('不支持 1080P 画质'),
    })
  })

  it('开启原生声音但模型不支持时返回 400', async () => {
    await expect(
      serviceOf().validateRender(generationOf({ clipAudio: true }), []),
    ).rejects.toMatchObject({
      errorCode: ErrorCode.VALIDATION_FAILED,
      message: expect.stringContaining('不支持原生声音'),
    })
  })

  it('合法组合放行', async () => {
    await expect(serviceOf().validateRender(generationOf(), [])).resolves.toBeUndefined()
  })
})
