/**
 * @file 视频发布登记服务测试
 * @description 验证登记发布（文案默认取生成任务、平台由投放位置推导、市场取生成任务而上传的成片为海外通用、发布时间默认登记时间）、同一成片同一投放位置重复登记返回 409、成片不存在、人工填报数据（互动率由服务端计算、写入冗余排序字段与趋势快照）、列表筛选排序与汇总，以及趋势查询；使用内存仓储与假存储。
 */
import { Logger } from '@nestjs/common'
import { type VideoPublicationMetrics } from '@knowframe/shared'
import { BusinessException } from '@exceptions/business.exception'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoPublicationSnapshotEntity } from '../entities/video-publication-snapshot.entity'
import type { VideoPublicationEntity } from '../entities/video-publication.entity'
import type { VideoRenderEntity } from '../entities/video-render.entity'
import { toPublicationMetrics } from '../publish/publication-metrics'
import { VideoPublicationService } from '../publish/video-publication.service'
import { InMemoryRepository } from './video-studio.fakes'

const metricsOf = (views: number): VideoPublicationMetrics =>
  toPublicationMetrics({
    views,
    likes: Math.floor(views / 10),
    comments: 0,
    shares: 0,
    saves: 0,
    followersGained: 0,
    avgWatchSec: 5,
    completionRate: 0.3,
  })

describe('VideoPublicationService', () => {
  let publications: InMemoryRepository<VideoPublicationEntity>
  let snapshots: InMemoryRepository<VideoPublicationSnapshotEntity>
  let renders: InMemoryRepository<VideoRenderEntity>
  let generations: InMemoryRepository<VideoGenerationEntity>
  let service: VideoPublicationService
  let generated: VideoRenderEntity
  let uploaded: VideoRenderEntity

  const publishedRow = (patch: Partial<VideoPublicationEntity> = {}): VideoPublicationEntity =>
    publications.seed({
      renderId: generated.id,
      generationId: null,
      title: 't',
      platform: 'douyin',
      placement: 'douyin-feed',
      market: 'cn',
      caption: 'c',
      hashtags: [],
      durationSec: 20,
      status: 'published',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      publishedAt: new Date(Date.now() - 3 * 3_600_000),
      metrics: null,
      views: 0,
      engagementRate: 0,
      metricsUpdatedAt: null,
      ...patch,
    })

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    publications = new InMemoryRepository<VideoPublicationEntity>()
    snapshots = new InMemoryRepository<VideoPublicationSnapshotEntity>()
    renders = new InMemoryRepository<VideoRenderEntity>()
    generations = new InMemoryRepository<VideoGenerationEntity>()
    service = new VideoPublicationService(
      publications as never,
      snapshots as never,
      renders as never,
      generations as never,
    )
    const generation = generations.seed({
      durationSec: 20,
      publishCopy: '生成的文案',
      hashtags: ['#valve', '#industry'],
    })
    generated = renders.seed({ generationId: generation.id, title: '阀门', storageKey: 'k' })
    uploaded = renders.seed({ generationId: null, title: null, storageKey: 'u' })
  })

  afterEach(() => jest.restoreAllMocks())

  it('登记发布：文案默认取生成任务，发布时间默认登记时间', async () => {
    const before = new Date()
    const publication = await service.register({
      renderId: generated.id,
      placement: 'douyin-feed',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
    })

    expect(publication).toMatchObject({
      renderId: generated.id,
      generationId: generated.generationId,
      platform: 'douyin',
      placement: 'douyin-feed',
      market: 'cn',
      title: '阀门',
      caption: '生成的文案',
      hashtags: ['#valve', '#industry'],
      status: 'published',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
    })
    expect(publication.publishedAt).toBeTruthy()
    expect(Date.parse(publication.publishedAt!)).toBeGreaterThanOrEqual(before.getTime())
  })

  it('登记时可以自定义文案、Hashtag 与发布时间', async () => {
    const publishedAt = '2026-12-07T02:00:00.000Z'
    const publication = await service.register({
      renderId: generated.id,
      placement: 'douyin-story',
      externalUrl: 'https://v.douyin.com/abc/',
      caption: '自定义',
      hashtags: ['#a'],
      publishedAt,
    })
    expect(publication).toMatchObject({
      placement: 'douyin-story',
      caption: '自定义',
      hashtags: ['#a'],
      publishedAt,
    })
  })

  it('上传的成片没有关联生成任务，市场取默认值', async () => {
    const publication = await service.register({
      renderId: uploaded.id,
      placement: 'douyin-story',
      externalUrl: 'https://www.douyin.com/video/9876543210987654321',
    })
    expect(publication).toMatchObject({ generationId: null, market: 'cn' })
  })

  it('同一成片在同一投放位置重复登记返回 409，其他投放位置可以登记', async () => {
    await service.register({
      renderId: generated.id,
      placement: 'douyin-feed',
      externalUrl: 'https://www.douyin.com/video/1234567890123456789',
    })
    const conflict = { errorCode: BusinessException.invalidState('x').errorCode, status: 409 }
    await expect(
      service.register({
        renderId: generated.id,
        placement: 'douyin-feed',
        externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      }),
    ).rejects.toMatchObject(conflict)

    await expect(
      service.register({
        renderId: generated.id,
        placement: 'douyin-story',
        externalUrl: 'https://www.douyin.com/video/9876543210987654321',
      }),
    ).resolves.toMatchObject({ placement: 'douyin-story' })
    expect(publications.rows.size).toBe(2)
  })

  it('成片不存在返回 404', async () => {
    await expect(
      service.register({
        renderId: '00000000-0000-4000-8000-000000000000',
        placement: 'douyin-feed',
        externalUrl: 'https://www.douyin.com/video/1234567890123456789',
      }),
    ).rejects.toMatchObject({ status: 404 })
  })

  it('列表按筛选条件与播放量排序，汇总与列表使用相同筛选', async () => {
    publishedRow({ placement: 'douyin-feed', views: 100, metrics: metricsOf(100) })
    publishedRow({ placement: 'douyin-story', views: 900, metrics: metricsOf(900) })
    publishedRow({
      platform: 'other',
      placement: 'douyin-story',
      views: 500,
      metrics: metricsOf(500),
    })

    const byViews = await service.list({ page: 1, pageSize: 10, sort: 'views' })
    expect(byViews.items.map(item => item.metrics?.views ?? null)).toEqual([900, 500, 100])
    const douyin = await service.list({ page: 1, pageSize: 10, sort: 'recent', platform: 'douyin' })
    expect(douyin.items.map(item => item.placement)).toEqual(['douyin-story', 'douyin-feed'])

    await expect(service.stats({ platform: 'douyin' })).resolves.toMatchObject({
      total: 2,
      published: 2,
      views: 1000,
    })
    await expect(service.stats({})).resolves.toMatchObject({ total: 3, published: 3, views: 1500 })
  })

  it('人工填报数据：互动率由服务端计算，写入冗余排序字段并保存趋势快照', async () => {
    const row = publishedRow()
    const updated = await service.updateMetrics(row.id, {
      metrics: {
        views: 1000,
        likes: 50,
        comments: 10,
        shares: 5,
        saves: 15,
        followersGained: 3,
        avgWatchSec: 8.5,
        completionRate: 0.4,
      },
    })

    expect(updated.metrics).toMatchObject({ views: 1000, engagementRate: 0.08 })
    expect(updated.metricsUpdatedAt).toBeTruthy()
    const fresh = publications.rows.get(row.id)!
    expect(fresh.views).toBe(1000)
    expect(fresh.engagementRate).toBe(0.08)
    expect([...snapshots.rows.values()]).toEqual([
      expect.objectContaining({ publicationId: row.id, metrics: fresh.metrics }),
    ])

    await expect(service.trend(row.id).then(trend => trend.points)).resolves.toHaveLength(1)
    await expect(service.updateMetrics('missing', { metrics: metricsOf(1) })).rejects.toMatchObject(
      {
        status: 404,
      },
    )
  })
})
