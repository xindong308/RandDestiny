/**
 * @file 发布记录展示与表单测试
 * @description 验证登记状态标签、投放位置展示名、百分比格式、发布对话框的投放位置可选状态（已登记的不可再登记）、登记请求与人工填报请求的构造与校验、成片列表的登记状态汇总，以及趋势图的指标取值与坐标计算。
 */
import type { VideoPublication, VideoPublicationMetricPoint } from '@knowframe/shared'
import { describe, expect, it } from 'vitest'
import {
  buildChartPoints,
  buildMetricsRequest,
  buildPlacementChoices,
  buildPublishRequest,
  formatPercent,
  metricValue,
  placementLabel,
  publicationStatusBadge,
  summarizeRenderPublications,
  toSvgAreaPath,
  toSvgPath,
} from './video-publication'

const RENDER_ID = '11111111-1111-4111-8111-111111111111'

const make = (patch: Partial<VideoPublication>): VideoPublication => ({
  id: '22222222-2222-4222-8222-222222222222',
  renderId: RENDER_ID,
  generationId: null,
  title: '校园悬疑短剧',
  platform: 'douyin',
  placement: 'douyin-feed',
  market: 'cn',
  caption: '',
  hashtags: [],
  status: 'published',
  externalUrl: 'https://www.douyin.com/video/1234567890123456789',
  publishedAt: '2026-01-01T00:00:00.000Z',
  metrics: null,
  metricsUpdatedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...patch,
})

const metrics = (views: number) => ({
  views,
  likes: 10,
  comments: 2,
  shares: 3,
  saves: 5,
  followersGained: 1,
  avgWatchSec: 6,
  completionRate: 0.3,
  engagementRate: 0.02,
})

describe('发布状态', () => {
  it('登记记录都显示为已发布', () => {
    expect(publicationStatusBadge(make({})).label).toBe('已发布')
  })
})

describe('展示格式', () => {
  it('投放位置显示为“平台 · 位置”，不重复平台名', () => {
    expect(placementLabel('douyin-feed')).toMatch(/^抖音 · /)
    expect(placementLabel('douyin-feed')).not.toMatch(/^抖音 · 抖音/)
    expect(placementLabel('other')).toMatch(/^其他平台 · /)
  })

  it('百分比保留指定位数，空值显示占位符', () => {
    expect(formatPercent(0.1234)).toBe('12.3%')
    expect(formatPercent(0.1234, 2)).toBe('12.34%')
    expect(formatPercent(null)).toBe('—')
  })
})

describe('buildPlacementChoices', () => {
  it('按平台分组；已登记的位置不可再选', () => {
    const groups = buildPlacementChoices([
      make({ placement: 'douyin-feed' }),
      make({ placement: 'douyin-story' }),
    ])
    expect(groups.map(group => group.platform)).toEqual(['抖音', '其他平台'])
    const choices = groups.flatMap(group => group.choices)
    expect(choices).toHaveLength(3)
    const disabled = choices.filter(choice => choice.disabled).map(choice => choice.value)
    expect(disabled).toEqual(['douyin-feed', 'douyin-story'])
    expect(choices.find(choice => choice.value === 'other')?.existing).toBeUndefined()
    expect(choices.find(choice => choice.value === 'other')?.disabled).toBe(false)
  })
})

describe('buildPublishRequest', () => {
  it('规范化 Hashtag 与文案，带上投放位置与平台链接', () => {
    const result = buildPublishRequest(RENDER_ID, {
      placement: 'douyin-feed',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      publishedAt: '',
      caption: '  校园演习风波 ',
      hashtags: ['短剧', '#短剧', '#剧情反转'],
    })
    expect(result).toEqual({
      ok: true,
      value: {
        renderId: RENDER_ID,
        placement: 'douyin-feed',
        externalUrl: 'https://www.douyin.com/video/1234567890123456789',
        caption: '校园演习风波',
        hashtags: expect.arrayContaining(['#短剧', '#剧情反转']),
      },
    })
  })

  it('填写发布时间时一并发送，不填时省略', () => {
    const withTime = buildPublishRequest(RENDER_ID, {
      placement: 'douyin-feed',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      publishedAt: '2026-12-07T02:00:00.000Z',
      caption: '',
      hashtags: [],
    })
    expect(withTime).toMatchObject({
      ok: true,
      value: expect.objectContaining({ publishedAt: '2026-12-07T02:00:00.000Z' }),
    })

    const withoutTime = buildPublishRequest(RENDER_ID, {
      placement: 'douyin-feed',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      publishedAt: '',
      caption: '',
      hashtags: [],
    })
    expect(withoutTime.ok && withoutTime.value.publishedAt).toBeUndefined()
  })

  it('链接缺失或不是合法链接、投放位置缺失时返回错误', () => {
    const noUrl = buildPublishRequest(RENDER_ID, {
      placement: 'douyin-feed',
      externalUrl: '',
      publishedAt: '',
      caption: '',
      hashtags: [],
    })
    expect(noUrl.ok).toBe(false)
    const badUrl = buildPublishRequest(RENDER_ID, {
      placement: 'douyin-feed',
      externalUrl: '不是链接',
      publishedAt: '',
      caption: '',
      hashtags: [],
    })
    expect(badUrl.ok).toBe(false)
  })

  it('未选择投放位置时提示先选择，多选时提示一次只能登记一个', () => {
    const base = {
      externalUrl: 'https://www.douyin.com/video/1',
      publishedAt: '',
      caption: '',
      hashtags: [],
    }
    const missing = buildPublishRequest(RENDER_ID, { ...base })
    expect(missing).toEqual({ ok: false, error: '请选择投放位置' })
    const multiple = buildPublishRequest(RENDER_ID, {
      ...base,
      placement: ['douyin-feed', 'douyin-story'] as never,
    })
    expect(multiple).toEqual({ ok: false, error: '一次只能登记一个投放位置' })
  })
})

describe('buildMetricsRequest', () => {
  it('接受合法的填报数据', () => {
    const result = buildMetricsRequest({
      views: 1000,
      likes: 50,
      comments: 10,
      shares: 5,
      saves: 15,
      followersGained: 3,
      avgWatchSec: 8.5,
      completionRate: 0.4,
    })
    expect(result.ok).toBe(true)
  })

  it('拒绝负数播放', () => {
    const result = buildMetricsRequest({
      views: -1,
      likes: 50,
      comments: 10,
      shares: 5,
      saves: 15,
      followersGained: 3,
      avgWatchSec: 8.5,
      completionRate: 0.4,
    })
    expect(result.ok).toBe(false)
  })
})

describe('趋势图', () => {
  const point = (iso: string, views: number): VideoPublicationMetricPoint => ({
    capturedAt: iso,
    metrics: metrics(views),
  })
  const box = { width: 120, height: 60, padding: 10 }

  it('互动 = 点赞 + 评论 + 分享 + 收藏', () => {
    expect(metricValue(metrics(100), 'interactions')).toBe(20)
    expect(metricValue(metrics(100), 'views')).toBe(100)
  })

  it('横轴按时间等比例，纵轴从 0 到最大值', () => {
    const points = buildChartPoints(
      [
        point('2026-01-01T00:00:00.000Z', 0),
        point('2026-01-01T00:01:00.000Z', 50),
        point('2026-01-01T00:04:00.000Z', 100),
      ],
      'views',
      box,
    )
    expect(points.map(p => [p.x, p.y])).toEqual([
      [10, 50],
      [35, 30],
      [110, 10],
    ])
    expect(toSvgPath(points)).toBe('M10.0,50.0 L35.0,30.0 L110.0,10.0')
  })

  it('面积路径沿基线闭合，少于两个点时不画', () => {
    const points = buildChartPoints(
      [point('2026-01-01T00:00:00.000Z', 0), point('2026-01-01T00:04:00.000Z', 100)],
      'views',
      box,
    )
    expect(toSvgAreaPath(points, 50)).toBe('M10.0,50.0 L110.0,10.0 L110.0,50.0 L10.0,50.0 Z')
    expect(toSvgAreaPath(points.slice(0, 1), 50)).toBe('')
    expect(toSvgAreaPath([], 50)).toBe('')
  })

  it('只有一个点时居中；最大值为 0 时画在底部；没有点返回空', () => {
    expect(buildChartPoints([point('2026-01-01T00:00:00.000Z', 0)], 'views', box)).toEqual([
      { x: 60, y: 50, value: 0, capturedAt: '2026-01-01T00:00:00.000Z' },
    ])
    expect(buildChartPoints([], 'views', box)).toEqual([])
  })
})

describe('summarizeRenderPublications', () => {
  it('没有登记时为未登记发布，按已登记的投放位置计数', () => {
    expect(summarizeRenderPublications([]).label).toBe('未登记发布')
    expect(summarizeRenderPublications([make({}), make({})])).toEqual({
      label: '已登记 2 处',
      color: 'success',
    })
  })
})
