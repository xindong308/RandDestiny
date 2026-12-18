/**
 * @file 镜头素材展示规则测试
 * @description 验证模型目录生成的选项与画质过滤、规格回退、镜头版本、付费提示、声音设置与生成请求的字段边界。
 */
import { describe, expect, it } from 'vitest'
import {
  type VideoClip,
  type VideoGeneration,
  type VideoStudioMeta,
  WHOLE_VIDEO_SHOT_INDEX,
} from '@knowframe/shared'
import {
  buildClipRenderFields,
  canRegenerateClip,
  canRetryClip,
  captionsLabel,
  changeClipModel,
  clipAudioLabel,
  clipModelOptions,
  clipResolutionOptions,
  clipShotLabel,
  describeClipEngine,
  describeClipRun,
  effectiveGuideMode,
  formatClipSpec,
  initialClipModes,
  initialClipSpec,
  isSilentAndUncaptioned,
  latestClips,
} from './video-clips'

const videoModel = (
  id: string,
  label: string,
  resolutions: VideoStudioMeta['models']['clipModels'][number]['resolutions'],
): VideoStudioMeta['models']['clipModels'][number] => ({
  id,
  label,
  model: `remote-${id}`,
  apiFormat: 'dashscope-video',
  resolutions,
  maxDurationSec: 15,
  maxReferenceImages: 5,
  supportsFirstFrame: true,
  supportsAudio: false,
})

const CATALOG: VideoStudioMeta['models']['clipModels'] = [
  videoModel('wan-r2v', '万相参考生视频', ['480P', '720P', '1080P']),
  videoModel('wan-i2v', '万相首帧生视频', ['720P', '1080P']),
  videoModel('wan-fast', '万相快速版', ['720P']),
]

const MODELS: VideoStudioMeta['models'] = {
  scriptModel: null,
  analysisModel: null,
  productViewModel: null,
  clipModels: CATALOG,
  defaultClipModel: 'wan-r2v',
  defaultClipResolution: '720P',
  configured: {
    'video-script': false,
    'video-analysis': false,
    'product-views': false,
    'clip-generation': true,
  },
}

const clip = (id: string, status: VideoClip['status'], createdAt: string): VideoClip => ({
  id,
  status,
  createdAt,
  generationId: 'g',
  shotIndex: 0,
  durationSec: 2,
  apiVersion: 'dashscope-video-v1',
  error: null,
  mediaUrl: null,
  audio: false,
})
describe('镜头素材展示', () => {
  it('只有明确结束的任务可重新生成', () => {
    for (const status of ['unknown', 'submitting', 'running', 'generated', 'pending'] as const)
      expect(canRegenerateClip(clip('a', status, '1'))).toBe(false)
    expect(canRegenerateClip(clip('a', 'succeeded', '1'))).toBe(true)
    expect(canRegenerateClip(clip('a', 'failed', '1'))).toBe(true)
  })
  it('任意状态的分镜都显示一键重试入口', () => {
    for (const status of [
      'unknown',
      'submitting',
      'running',
      'generated',
      'pending',
      'succeeded',
      'failed',
    ] as const)
      expect(canRetryClip(clip('a', status, '1'))).toBe(true)
  })
  it('模型选项来自模型设置目录', () => {
    expect(clipModelOptions(CATALOG)).toEqual([
      { value: 'wan-r2v', label: '万相参考生视频' },
      { value: 'wan-i2v', label: '万相首帧生视频' },
      { value: 'wan-fast', label: '万相快速版' },
    ])
  })
  it('模型不支持的画质被禁用，目录缺失时不做限制', () => {
    expect(clipResolutionOptions(CATALOG, 'wan-fast')).toEqual([
      { value: '480P', label: '480P 标清', disabled: true },
      { value: '720P', label: '720P 高清', disabled: false },
      { value: '1080P', label: '1080P 全高清', disabled: true },
    ])
    expect(clipResolutionOptions(undefined, 'any-model').every(option => !option.disabled)).toBe(
      true,
    )
  })
  it('规格优先取任务设置，其次模型设置里的默认值', () => {
    const generation = { clipResolution: null, clipModel: null } as VideoGeneration
    expect(initialClipSpec(generation, undefined)).toEqual({
      resolution: '720P',
      model: '',
    })
    expect(initialClipSpec(generation, MODELS)).toEqual({ resolution: '720P', model: 'wan-r2v' })
    expect(
      initialClipSpec({ clipResolution: '1080P', clipModel: 'wan-i2v' } as VideoGeneration, MODELS),
    ).toEqual({ resolution: '1080P', model: 'wan-i2v' })
  })
  it('目录外的模型与不受支持的画质回退到可用组合', () => {
    expect(
      initialClipSpec(
        { clipResolution: '1080P', clipModel: 'legacy-model' } as VideoGeneration,
        MODELS,
      ),
    ).toEqual({ resolution: '1080P', model: 'wan-r2v' })
    expect(
      initialClipSpec({ clipResolution: '480P', clipModel: 'wan-fast' } as VideoGeneration, MODELS),
    ).toEqual({ resolution: '720P', model: 'wan-fast' })
    expect(changeClipModel(CATALOG, { model: 'wan-r2v', resolution: '1080P' }, 'wan-fast')).toEqual(
      { model: 'wan-fast', resolution: '720P' },
    )
    expect(changeClipModel(CATALOG, { model: 'wan-r2v', resolution: '1080P' }, 'wan-i2v')).toEqual({
      model: 'wan-i2v',
      resolution: '1080P',
    })
  })
  it('素材规格展示画质与模型展示名，目录外的标识显示原值', () => {
    expect(formatClipSpec({ resolution: '1080P', model: 'wan-i2v' }, CATALOG)).toBe(
      '1080P · 万相首帧生视频',
    )
    expect(formatClipSpec({ resolution: '720P', model: 'legacy-model' }, CATALOG)).toBe(
      '720P · legacy-model',
    )
    expect(formatClipSpec({ resolution: null, model: null })).toBe('—')
    expect(formatClipSpec({})).toBe('—')
  })
  it('同镜头选择最新记录且不修改输入', () => {
    const old = clip('old', 'succeeded', '2026-12-09T00:00:00Z')
    const recent = clip('new', 'running', '2026-12-10T00:00:00Z')
    expect(latestClips([old, recent])).toEqual([recent])
  })
  it('整段素材的镜头序号显示为“整段”，并排在逐镜头素材之前', () => {
    expect(clipShotLabel(WHOLE_VIDEO_SHOT_INDEX)).toBe('整段')
    expect(clipShotLabel(0)).toBe('1')
    const whole = { ...clip('whole', 'succeeded', '2026-12-10T00:00:00Z'), shotIndex: -1 }
    const first = clip('first', 'succeeded', '2026-12-09T00:00:00Z')
    expect(latestClips([first, whole]).map(c => c.id)).toEqual(['whole', 'first'])
  })
})

describe('生成方式与引导方式', () => {
  const SPEC = { resolution: '720P', model: 'wan-r2v' } as const
  const MODES = { splitMode: 'single', guideMode: 'first_frame' } as const

  it('默认取任务已选的方式', () => {
    expect(initialClipModes({ clipSplitMode: 'single', clipGuideMode: 'reference' })).toEqual({
      splitMode: 'single',
      guideMode: 'reference',
    })
  })

  it('没有首帧图时首帧优先退回参考图优先', () => {
    expect(effectiveGuideMode('first_frame', true)).toBe('first_frame')
    expect(effectiveGuideMode('first_frame', false)).toBe('reference')
    expect(effectiveGuideMode('reference', false)).toBe('reference')
  })

  it('渲染字段始终包含规格、方式与声音设置，不再发送 generateClips', () => {
    const input = {
      regenerateClipIds: ['c1'],
      spec: SPEC,
      modes: MODES,
      audio: true,
      hasFirstFrame: true,
    }
    expect(buildClipRenderFields(input)).toEqual({
      regenerateClipIds: ['c1'],
      clipResolution: '720P',
      clipModel: 'wan-r2v',
      clipSplitMode: 'single',
      clipGuideMode: 'first_frame',
      clipAudio: true,
    })
    expect(buildClipRenderFields(input)).not.toHaveProperty('captionsEnabled')
    expect(buildClipRenderFields({ ...input, hasFirstFrame: false }).clipGuideMode).toBe(
      'reference',
    )
    const silent = buildClipRenderFields({ ...input, audio: false })
    expect(silent.clipAudio).toBe(false)
    expect(silent).not.toHaveProperty('generateClips')
    // 没有可用模型时不发送空模型标识，由服务端沿用任务设置
    expect(buildClipRenderFields({ ...input, spec: { ...SPEC, model: '  ' } })).not.toHaveProperty(
      'clipModel',
    )
  })

  it('确认文案包含规格、方式、重做数量与声音设置', () => {
    const base = {
      regenerateClipIds: ['a', 'b'],
      spec: SPEC,
      modes: MODES,
      audio: false,
      hasFirstFrame: false,
    }
    const text = describeClipRun(base, CATALOG)
    expect(text).toContain('720P · 万相参考生视频')
    expect(text).toContain('整段一次生成')
    expect(text).toContain('第一段参考图优先')
    expect(text).toContain('2 个重做素材')
    expect(text).toContain('静音')
    expect(text).toContain('更改声音设置会按新设置生成新素材')
    expect(text).toContain('不会重复计费')
    expect(describeClipRun({ ...base, audio: true }, CATALOG)).toContain('含原生声音')
    expect(text).not.toContain('字幕')
    expect(describeClipEngine(true).description).toContain('环境音和动作声音')
    expect(describeClipEngine(false).title).toContain('静音')
    expect(clipAudioLabel(true)).toBe('有声')
    expect(clipAudioLabel(false)).toBe('静音')
    expect(captionsLabel(true)).toBe('有字幕')
    expect(captionsLabel(false)).toBe('无字幕')
  })

  it('只有声音与字幕都关闭时提醒成片只剩画面', () => {
    expect(isSilentAndUncaptioned(false, false)).toBe(true)
    expect(isSilentAndUncaptioned(true, false)).toBe(false)
    expect(isSilentAndUncaptioned(false, true)).toBe(false)
    expect(isSilentAndUncaptioned(true, true)).toBe(false)
  })
})
