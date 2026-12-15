/**
 * @file 共享 schema 测试
 * @description 验证通用 schema（分页、Hashtag 规范化）与发布平台画像对合法与非法样例的校验结果，保证前后端契约稳定。
 */
import { describe, expect, it } from 'vitest'
import {
  findAudience,
  hasMarketAudience,
  hashtagList,
  normalizeHashtag,
  PaginationQuerySchema,
  PUBLISH_AUDIENCES,
  PUBLISH_MARKETS,
  PublishMarket,
} from '../index'

describe('PaginationQuerySchema', () => {
  it('把 query 字符串转换为数字并填充默认值', () => {
    expect(PaginationQuerySchema.parse({ page: '2' })).toEqual({ page: 2, pageSize: 20 })
  })

  it('拒绝超出上限的 pageSize', () => {
    expect(PaginationQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false)
  })
})

describe('normalizeHashtag', () => {
  it('补 # 并保留原语言与大小写', () => {
    expect(normalizeHashtag('  SkinCare ')).toBe('#SkinCare')
    expect(normalizeHashtag('##护肤')).toBe('#护肤')
    expect(normalizeHashtag('# glowup')).toBe('#glowup')
    expect(normalizeHashtag('＃美妆')).toBe('#美妆')
  })

  it('空正文、含空白或含 # 时返回 null', () => {
    expect(normalizeHashtag('')).toBeNull()
    expect(normalizeHashtag(' # ')).toBeNull()
    expect(normalizeHashtag('skin care')).toBeNull()
    expect(normalizeHashtag('#a#b')).toBeNull()
  })
})

describe('hashtagList', () => {
  it('逐个规范化并忽略大小写去重', () => {
    expect(hashtagList(5).parse(['skincare', '#SkinCare', '＃美妆'])).toEqual([
      '#skincare',
      '#美妆',
    ])
  })

  it('拒绝无效 Hashtag 与超出数量上限', () => {
    expect(hashtagList(5).safeParse(['skin care']).success).toBe(false)
    const many = Array.from({ length: 6 }, (_, i) => `tag${i}`)
    expect(hashtagList(5).safeParse(many).success).toBe(false)
  })
})

describe('发布平台画像', () => {
  it('每个平台都有完整画像，按市场返回对应画像', () => {
    expect(findAudience('douyin', 'cn')).toBe(PUBLISH_AUDIENCES.douyin.cn)
    expect(findAudience('douyin', 'global')).toBe(PUBLISH_AUDIENCES.douyin.global)
    expect(hasMarketAudience('douyin', 'cn')).toBe(true)
    expect(hasMarketAudience('douyin', 'global')).toBe(true)
    expect(hasMarketAudience('other', 'global')).toBe(true)
  })

  it('每个目标市场都有中文名称且不重复', () => {
    expect(PUBLISH_MARKETS.map(market => market.id).sort()).toEqual(
      Object.values(PublishMarket).sort(),
    )
    expect(PUBLISH_MARKETS.every(market => market.label.length > 0)).toBe(true)
  })
})
