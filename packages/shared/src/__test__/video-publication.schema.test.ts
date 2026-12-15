/**
 * @file 视频发布 schema 测试
 * @description 验证登记发布请求（链接、发布时间、文案与 Hashtag 规范化）、发布数据列表查询默认值、人工填报数据请求与发布记录对合法与非法样例的校验结果，保证前后端契约稳定。
 */
import { describe, expect, it } from 'vitest'
import {
  RegisterVideoPublicationRequestSchema,
  UpdateVideoPublicationMetricsRequestSchema,
  VIDEO_MAX_PUBLISH_COPY,
  VideoPublicationListQuerySchema,
  VideoPublicationSchema,
  VideoPublicationSort,
} from '../index'

const RENDER_ID = '0b8f3c1e-2d4a-4c6b-9e8f-1a2b3c4d5e6f'
const PUBLICATION_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'

describe('RegisterVideoPublicationRequestSchema', () => {
  it('文案去空白，Hashtag 补 # 并去重，发布时间可省略', () => {
    expect(
      RegisterVideoPublicationRequestSchema.parse({
        renderId: RENDER_ID,
        placement: 'douyin-feed',
        externalUrl: 'https://www.douyin.com/video/1234567890123456789',
        caption: '  偷开吸粪车混进校园  ',
        hashtags: ['短剧', '#短剧', '#剧情反转'],
      }),
    ).toEqual({
      renderId: RENDER_ID,
      placement: 'douyin-feed',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      caption: '偷开吸粪车混进校园',
      hashtags: ['#短剧', '#剧情反转'],
    })
    expect(
      RegisterVideoPublicationRequestSchema.parse({
        renderId: RENDER_ID,
        placement: 'douyin-feed',
        externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      }).publishedAt,
    ).toBeUndefined()
  })

  it('拒绝缺失链接、非链接字符串、未知投放位置、非 uuid 成片与超长文案', () => {
    const base = {
      renderId: RENDER_ID,
      placement: 'douyin-feed',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
    }
    expect(
      RegisterVideoPublicationRequestSchema.safeParse({ ...base, externalUrl: undefined }).success,
    ).toBe(false)
    expect(
      RegisterVideoPublicationRequestSchema.safeParse({ ...base, externalUrl: '不是链接' }).success,
    ).toBe(false)
    expect(
      RegisterVideoPublicationRequestSchema.safeParse({ ...base, placement: 'snapchat' }).success,
    ).toBe(false)
    expect(
      RegisterVideoPublicationRequestSchema.safeParse({ ...base, renderId: 'x' }).success,
    ).toBe(false)
    expect(
      RegisterVideoPublicationRequestSchema.safeParse({
        ...base,
        caption: 'a'.repeat(VIDEO_MAX_PUBLISH_COPY + 1),
      }).success,
    ).toBe(false)
  })
})

describe('UpdateVideoPublicationMetricsRequestSchema', () => {
  const metrics = {
    views: 100,
    likes: 5,
    comments: 1,
    shares: 1,
    saves: 2,
    followersGained: 0,
    avgWatchSec: 7.5,
    completionRate: 0.4,
  }

  it('接受人工填报的数据；互动率由服务端计算，不需要提供', () => {
    expect(UpdateVideoPublicationMetricsRequestSchema.parse({ metrics })).toEqual({ metrics })
  })

  it('拒绝负数播放与超出 0–1 的完播率', () => {
    expect(
      UpdateVideoPublicationMetricsRequestSchema.safeParse({ metrics: { ...metrics, views: -1 } })
        .success,
    ).toBe(false)
    expect(
      UpdateVideoPublicationMetricsRequestSchema.safeParse({
        metrics: { ...metrics, completionRate: 1.2 },
      }).success,
    ).toBe(false)
  })
})

describe('VideoPublicationListQuerySchema', () => {
  it('默认第一页、按最近排序，查询字符串数字被转换', () => {
    expect(VideoPublicationListQuerySchema.parse({ page: '2', pageSize: '10' })).toEqual({
      page: 2,
      pageSize: 10,
      sort: VideoPublicationSort.RECENT,
    })
  })

  it('拒绝未知的排序', () => {
    expect(VideoPublicationListQuerySchema.safeParse({ sort: 'likes' }).success).toBe(false)
  })
})

describe('VideoPublicationSchema', () => {
  const publication = {
    id: PUBLICATION_ID,
    renderId: RENDER_ID,
    generationId: null,
    title: '偷开吸粪车混进校园',
    platform: 'douyin',
    placement: 'douyin-feed',
    market: 'cn',
    caption: '校园演习风波',
    hashtags: ['#短剧'],
    status: 'published',
    externalUrl: 'https://www.douyin.com/video/1234567890123456789',
    publishedAt: '2026-12-07T00:00:00.000Z',
    metrics: {
      views: 100,
      likes: 5,
      comments: 1,
      shares: 1,
      saves: 2,
      followersGained: 0,
      avgWatchSec: 7.5,
      completionRate: 0.4,
      engagementRate: 0.09,
    },
    metricsUpdatedAt: '2026-12-07T01:00:00.000Z',
    createdAt: '2026-12-07T00:00:00.000Z',
    updatedAt: '2026-12-07T01:00:00.000Z',
  }

  it('接受完整的发布登记记录', () => {
    expect(VideoPublicationSchema.safeParse(publication).success).toBe(true)
  })

  it('拒绝超出 0–1 的完播率与负数播放', () => {
    expect(
      VideoPublicationSchema.safeParse({
        ...publication,
        metrics: { ...publication.metrics, completionRate: 1.2 },
      }).success,
    ).toBe(false)
    expect(
      VideoPublicationSchema.safeParse({
        ...publication,
        metrics: { ...publication.metrics, views: -1 },
      }).success,
    ).toBe(false)
  })
})
