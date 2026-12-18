/**
 * @file 视频工作室 schema 测试
 * @description 验证生成任务表单（创作想法或自备剧本、画面风格、时长与必选画幅）、风格预设、渲染请求、发布文案修改、创作依据、评分提交与评分汇总查询对合法与非法样例的校验结果，保证前后端契约稳定。
 */
import { describe, expect, it } from 'vitest'
import {
  CreateVideoGenerationRequestSchema,
  DEFAULT_OUTPUT_LANGUAGE,
  findVideoStylePreset,
  RATING_DEFAULT_RATER_ID,
  RATING_MAX_TAGS,
  RenderVideoRequestSchema,
  UpdateVideoPublishCopyRequestSchema,
  UpsertVideoRatingRequestSchema,
  VIDEO_DEFAULT_DURATION_SEC,
  VIDEO_MAX_HASHTAGS,
  VIDEO_MAX_PUBLISH_COPY,
  VIDEO_MAX_STYLE,
  VIDEO_MAX_USER_SCRIPT,
  VIDEO_VISUAL_STYLE_PRESETS,
  VideoCreativeBasisSchema,
  VideoRatingSummaryQuerySchema,
  VideoStudioModelSummarySchema,
} from '../index'

const RENDER_ID = '0b8f3c1e-2d4a-4c6b-9e8f-1a2b3c4d5e6f'
const SCORES = { hook: 4, script: 3, visual: 5, audio: 2, pacing: 4 }

describe('CreateVideoGenerationRequestSchema', () => {
  it('把表单空字符串视为未填写并填充默认值；画幅必填', () => {
    expect(
      CreateVideoGenerationRequestSchema.parse({
        inputText: '   ',
        durationSec: '',
        aspectRatio: '16:9',
        outputLanguage: '',
        visualStyle: '',
        clipAudio: '',
        captionsEnabled: '',
      }),
    ).toEqual({
      clipAudio: false,
      captionsEnabled: true,
      inputText: undefined,
      visualStyle: undefined,
      durationSec: VIDEO_DEFAULT_DURATION_SEC,
      aspectRatio: '16:9',
      outputLanguage: DEFAULT_OUTPUT_LANGUAGE,
    })
    // 不传画幅时校验失败：横屏与竖屏由用户自行选择，不设默认
    expect(CreateVideoGenerationRequestSchema.safeParse({ inputText: 'a' }).success).toBe(false)
  })

  it('把表单中的时长字符串转换为数字', () => {
    const result = CreateVideoGenerationRequestSchema.parse({
      inputText: ' 新品 ',
      aspectRatio: '9:16',
      durationSec: '15',
    })
    expect(result).toMatchObject({ inputText: '新品', durationSec: 15 })
  })

  it('拒绝超出范围的时长和未知画幅', () => {
    const parse = (extra: Record<string, unknown>): boolean =>
      CreateVideoGenerationRequestSchema.safeParse({ aspectRatio: '9:16', ...extra }).success
    expect(parse({ durationSec: '301' })).toBe(false)
    expect(parse({ durationSec: '1' })).toBe(false)
    expect(CreateVideoGenerationRequestSchema.safeParse({ aspectRatio: '4:3' }).success).toBe(false)
  })

  it('接受自备剧本与创作想法，剧本超长被拒绝', () => {
    expect(
      CreateVideoGenerationRequestSchema.parse({
        aspectRatio: '16:9',
        userScript: '  第一场 咖啡店 日\n林小满：你还在等我？  ',
      }),
    ).toMatchObject({ userScript: '第一场 咖啡店 日\n林小满：你还在等我？' })
    expect(
      CreateVideoGenerationRequestSchema.safeParse({
        aspectRatio: '16:9',
        userScript: 'a'.repeat(VIDEO_MAX_USER_SCRIPT + 1),
      }).success,
    ).toBe(false)
  })

  it('接受短剧题材并按需校验短剧选项；自备剧本与题材互斥', () => {
    const parse = (extra: Record<string, unknown>): boolean =>
      CreateVideoGenerationRequestSchema.safeParse({ aspectRatio: '9:16', ...extra }).success
    expect(
      CreateVideoGenerationRequestSchema.parse({ aspectRatio: '9:16', genreId: 'suspense_twist' })
        .genreId,
    ).toBe('suspense_twist')
    // 短剧专属选项必须先选题材
    expect(parse({ mood: 'humor' })).toBe(false)
    expect(parse({ genreId: 'comedy_skit', mood: 'humor' })).toBe(true)
    expect(parse({ genreId: 'not_a_genre' })).toBe(false)
    // 剧本已决定剧情结构，不能再选题材
    expect(parse({ userScript: '第一场', genreId: 'comedy_skit' })).toBe(false)
  })

  it('按 multipart 字符串解析声音开关，字符串 false 不会被当成 true', () => {
    const parse = (clipAudio: unknown): unknown =>
      CreateVideoGenerationRequestSchema.parse({ aspectRatio: '9:16', clipAudio }).clipAudio
    expect(parse('true')).toBe(true)
    expect(parse('1')).toBe(true)
    expect(parse(true)).toBe(true)
    expect(parse('false')).toBe(false)
    expect(parse('0')).toBe(false)
    expect(parse(false)).toBe(false)
    expect(parse(undefined)).toBe(false)
    expect(
      CreateVideoGenerationRequestSchema.safeParse({ aspectRatio: '9:16', clipAudio: 'yes' })
        .success,
    ).toBe(false)
  })

  it('字幕开关默认开启，按 multipart 字符串解析', () => {
    const parse = (captionsEnabled: unknown): unknown =>
      CreateVideoGenerationRequestSchema.parse({ aspectRatio: '9:16', captionsEnabled })
        .captionsEnabled
    expect(parse(undefined)).toBe(true)
    expect(parse('true')).toBe(true)
    expect(parse('false')).toBe(false)
    expect(parse('0')).toBe(false)
    expect(
      CreateVideoGenerationRequestSchema.safeParse({
        aspectRatio: '9:16',
        captionsEnabled: 'no',
      }).success,
    ).toBe(false)
    expect(RenderVideoRequestSchema.parse({ captionsEnabled: false }).captionsEnabled).toBe(false)
    expect(RenderVideoRequestSchema.parse({}).captionsEnabled).toBeUndefined()
  })

  it('接受预设或手动填写的画面风格，拒绝超长风格', () => {
    expect(
      CreateVideoGenerationRequestSchema.parse({
        aspectRatio: '9:16',
        visualStyle: ' 赛博朋克霓虹 ',
      }),
    ).toMatchObject({ visualStyle: '赛博朋克霓虹' })
    expect(
      CreateVideoGenerationRequestSchema.safeParse({
        aspectRatio: '9:16',
        visualStyle: 'a'.repeat(VIDEO_MAX_STYLE + 1),
      }).success,
    ).toBe(false)
  })

  it('风格预设取值唯一且不超过长度上限', () => {
    const labels = VIDEO_VISUAL_STYLE_PRESETS.map(preset => preset.label)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels.every(label => label.length <= VIDEO_MAX_STYLE)).toBe(true)
    expect(findVideoStylePreset(VIDEO_VISUAL_STYLE_PRESETS, labels[0] ?? '')?.label).toBe(labels[0])
    expect(findVideoStylePreset(VIDEO_VISUAL_STYLE_PRESETS, '手动风格')).toBeUndefined()
  })
})

describe('UpdateVideoPublishCopyRequestSchema', () => {
  it('规范化并去重 Hashtag，保留发布文案', () => {
    expect(
      UpdateVideoPublishCopyRequestSchema.parse({
        publishCopy: ' Valve tips ',
        hashtags: ['valve', '#Valve', '＃industrial'],
      }),
    ).toEqual({ publishCopy: 'Valve tips', hashtags: ['#valve', '#industrial'] })
  })

  it('允许清空发布文案，拒绝空修改、超长文案、带空格或过多的 Hashtag', () => {
    expect(UpdateVideoPublishCopyRequestSchema.parse({ publishCopy: '' })).toEqual({
      publishCopy: '',
    })
    expect(UpdateVideoPublishCopyRequestSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateVideoPublishCopyRequestSchema.safeParse({
        publishCopy: 'a'.repeat(VIDEO_MAX_PUBLISH_COPY + 1),
      }).success,
    ).toBe(false)
    expect(
      UpdateVideoPublishCopyRequestSchema.safeParse({ hashtags: ['ball valve'] }).success,
    ).toBe(false)
    const many = Array.from({ length: VIDEO_MAX_HASHTAGS + 1 }, (_, i) => `#tag${i}`)
    expect(UpdateVideoPublishCopyRequestSchema.safeParse({ hashtags: many }).success).toBe(false)
  })
})

describe('VideoCreativeBasisSchema', () => {
  it('接受开场钩子与创作思路', () => {
    const basis = {
      hookPattern: '开头展示冲突',
      rationale: '按题材节拍组织剧情',
    }
    expect(VideoCreativeBasisSchema.parse(basis)).toEqual(basis)
  })
})

describe('RenderVideoRequestSchema', () => {
  it('允许不提交修改直接渲染', () => {
    expect(RenderVideoRequestSchema.parse({})).toEqual({})
  })

  it('拒绝空分镜列表和空标题', () => {
    expect(RenderVideoRequestSchema.safeParse({ shots: [] }).success).toBe(false)
    expect(RenderVideoRequestSchema.safeParse({ title: '  ' }).success).toBe(false)
  })
})

describe('UpsertVideoRatingRequestSchema', () => {
  it('去重并去除空标签，填充默认评分人，空评语视为未填写', () => {
    const result = UpsertVideoRatingRequestSchema.parse({
      renderId: RENDER_ID,
      scores: SCORES,
      tags: ['开头太慢', ' 开头太慢 ', '', '画质差'],
      comment: '   ',
    })
    expect(result.tags).toEqual(['开头太慢', '画质差'])
    expect(result.comment).toBeUndefined()
    expect(result.raterId).toBe(RATING_DEFAULT_RATER_ID)
  })

  it('拒绝超出 1–5 的分数、非整数分数和缺少的维度', () => {
    const parse = (scores: unknown): boolean =>
      UpsertVideoRatingRequestSchema.safeParse({ renderId: RENDER_ID, scores }).success
    expect(parse({ ...SCORES, hook: 6 })).toBe(false)
    expect(parse({ ...SCORES, hook: 0 })).toBe(false)
    expect(parse({ ...SCORES, hook: 3.5 })).toBe(false)
    const { pacing: _pacing, ...missing } = SCORES
    expect(parse(missing)).toBe(false)
  })

  it('拒绝未知维度和过多标签', () => {
    expect(
      UpsertVideoRatingRequestSchema.safeParse({
        renderId: RENDER_ID,
        scores: { ...SCORES, extra: 3 },
      }).success,
    ).toBe(false)
    const tags = Array.from({ length: RATING_MAX_TAGS + 1 }, (_, i) => `标签${i}`)
    expect(
      UpsertVideoRatingRequestSchema.safeParse({ renderId: RENDER_ID, scores: SCORES, tags })
        .success,
    ).toBe(false)
  })
})

describe('VideoRatingSummaryQuerySchema', () => {
  it('转换 limit 并接受带时区的时间范围', () => {
    const result = VideoRatingSummaryQuerySchema.parse({
      since: '2026-01-01T00:00:00+08:00',
      until: '2026-01-02T00:00:00Z',
      limit: '50',
    })
    expect(result.limit).toBe(50)
  })

  it('拒绝 since 晚于 until', () => {
    const result = VideoRatingSummaryQuerySchema.safeParse({
      since: '2026-02-01T00:00:00Z',
      until: '2026-01-01T00:00:00Z',
    })
    expect(result.success).toBe(false)
  })
})

describe('VideoStudioModelSummarySchema', () => {
  const base = {
    scriptModel: null,
    analysisModel: null,
    productViewModel: null,
    shotReferenceModel: null,
    clipModels: [],
    defaultClipModel: null,
    defaultClipResolution: '720P',
    configured: {
      'video-script': true,
      'video-analysis': false,
      'product-views': true,
      'clip-generation': false,
      'shot-reference-image': true,
    },
  }

  it('分镜参考图环节摘要与配置标记默认可为空且为必填字段', () => {
    expect(VideoStudioModelSummarySchema.parse(base).shotReferenceModel).toBeNull()
    expect(
      VideoStudioModelSummarySchema.parse(base).configured['shot-reference-image'],
    ).toBe(true)
  })

  it('缺少分镜参考图环节字段时校验失败', () => {
    const { shotReferenceModel: _shot, ...withoutShot } = base
    expect(VideoStudioModelSummarySchema.safeParse(withoutShot).success).toBe(false)
    const { 'shot-reference-image': _flag, ...configuredWithoutShot } = base.configured
    expect(
      VideoStudioModelSummarySchema.safeParse({ ...base, configured: configuredWithoutShot })
        .success,
    ).toBe(false)
  })
})
