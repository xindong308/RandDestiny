/**
 * @file 镜头模型目录校验测试
 * @description 验证提交渲染前的两项目录校验：模型标识不在目录中、所选画质不被该模型支持时都返回 400 校验错误，合法组合放行；不连接数据库与 ComfyUI。
 */
import {
  ErrorCode,
  type VideoClipModelEntryInput,
  VideoClipGuideMode,
  VideoClipSplitMode,
} from '@knowframe/shared'
import { VideoClipService } from '../clips/video-clip.service'
import type { VideoClipEntity } from '../entities/video-clip.entity'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import { describeClipSpecProblem } from '../settings/clip-model-catalog'
import { ModelRuntimeConfig } from '../settings/model-runtime-config.service'
import type { ModelSettingsRecord } from '../settings/model-settings.repository'
import { defaultModelSettings } from '../settings/model-settings.repository'
import { fakeConfig, InMemoryRepository } from './video-studio.fakes'

const MODELS: VideoClipModelEntryInput[] = [
  { id: 'happywan', label: 'HappyWan', resolutions: ['480P', '720P', '1080P'] },
  { id: 'wan-fast', label: '万相快速版', resolutions: ['720P'] },
]

/** 用户保存过的设置：目录含只支持 720P 的自定义模型 */
const savedRecord = (): ModelSettingsRecord => ({
  settings: {
    ...defaultModelSettings(),
    clipModels: MODELS.map(model => ({ ...model, resolutions: [...model.resolutions] })),
  },
  apiKey: null,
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

const serviceOf = (): VideoClipService =>
  new VideoClipService(
    new InMemoryRepository<VideoClipEntity>() as never,
    { engine: { id: 'comfyui', label: 'ComfyUI' }, prepare: jest.fn() } as never,
    {} as never,
    new ModelRuntimeConfig(
      { load: async () => savedRecord() } as never,
      fakeConfig({ MASTRA_ENGINE: undefined, COMFYUI_VIDEO_RESOLUTION: '720P' }),
    ),
  )

describe('describeClipSpecProblem', () => {
  it('模型在目录中且画质被支持时放行', () => {
    expect(
      describeClipSpecProblem({ models: MODELS, model: 'wan-fast', resolution: '720P' }),
    ).toBeNull()
  })

  it('模型不在目录中时给出可读原因', () => {
    expect(
      describeClipSpecProblem({ models: MODELS, model: 'wan-slow', resolution: '720P' }),
    ).toContain('不在模型设置的可选目录中')
  })

  it('画质不被该模型支持时列出可选画质', () => {
    expect(
      describeClipSpecProblem({ models: MODELS, model: 'wan-fast', resolution: '1080P' }),
    ).toBe('模型 万相快速版（wan-fast）不支持 1080P 画质，可选：720P')
  })
})

describe('VideoClipService.validateRender 的目录校验', () => {
  it('模型不存在时返回 400 校验错误', async () => {
    await expect(
      serviceOf().validateRender(generationOf({ clipModel: 'wan-slow' }), []),
    ).rejects.toMatchObject({
      errorCode: ErrorCode.VALIDATION_FAILED,
      status: 400,
    })
  })

  it('画质不被模型支持时返回 400 校验错误并说明原因', async () => {
    await expect(
      serviceOf().validateRender(
        generationOf({ clipModel: 'wan-fast', clipResolution: '1080P' }),
        [],
      ),
    ).rejects.toMatchObject({
      errorCode: ErrorCode.VALIDATION_FAILED,
      status: 400,
      message: expect.stringContaining('不支持 1080P 画质'),
    })
  })

  it('未选择时按目录默认模型与画质校验并放行', async () => {
    await expect(serviceOf().validateRender(generationOf(), [])).resolves.toBeUndefined()
  })

  it('mock 镜头生成服务下仍按未配置处理', async () => {
    const service = new VideoClipService(
      new InMemoryRepository<VideoClipEntity>() as never,
      { engine: { id: 'mock', label: '模拟镜头生成' }, prepare: jest.fn() } as never,
      {} as never,
      new ModelRuntimeConfig(
        { load: async () => savedRecord() } as never,
        fakeConfig({ MASTRA_ENGINE: undefined, COMFYUI_VIDEO_RESOLUTION: '720P' }),
      ),
    )
    await expect(service.validateRender(generationOf(), [])).rejects.toMatchObject({
      errorCode: ErrorCode.INVALID_STATE,
    })
  })
})
