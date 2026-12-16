/**
 * @file 角色设定图协议测试
 * @description 验证生成请求的修改意见长度、上传请求的角色名、回选历史版本参数、按角色分组的设定图集合与单个版本的合法与非法样例。
 */
import { describe, expect, it } from 'vitest'
import { VIDEO_MAX_CHARACTER_NAME } from '../constants/video-drama.constants'
import { PRODUCT_VIEW_MAX_NOTE } from '../constants/video-studio.constants'
import {
  GenerateProductViewsRequestSchema,
  ProductViewItemSchema,
  ProductViewSetSchema,
  SelectProductViewRequestSchema,
  UploadProductViewRequestSchema,
} from '../schemas/video-product-view.schema'

const item = {
  id: '00000000-0000-4000-8000-000000000001',
  generationId: '00000000-0000-4000-8000-000000000002',
  characterName: '林晚',
  status: 'succeeded',
  source: 'generated',
  note: null,
  engine: 'agy',
  error: null,
  imageUrl: '/api/v1/video-generations/x/product-views/items/y/image',
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T00:00:00.000Z',
}

describe('角色设定图协议', () => {
  it('生成请求只接受修改意见，并去掉首尾空白', () => {
    expect(GenerateProductViewsRequestSchema.parse({})).toEqual({})
    expect(GenerateProductViewsRequestSchema.parse({ note: ' 背景更亮 ' })).toEqual({
      note: '背景更亮',
    })
    expect(
      GenerateProductViewsRequestSchema.safeParse({ note: 'x'.repeat(PRODUCT_VIEW_MAX_NOTE + 1) })
        .success,
    ).toBe(false)
    expect(GenerateProductViewsRequestSchema.parse({ characterNames: [' 林晚 '] })).toEqual({
      characterNames: ['林晚'],
    })
    expect(GenerateProductViewsRequestSchema.safeParse({ characterNames: [] }).success).toBe(false)
  })

  it('上传请求需要角色名，去空白且不超过长度上限', () => {
    expect(UploadProductViewRequestSchema.parse({ characterName: ' 林晚 ' })).toEqual({
      characterName: '林晚',
    })
    expect(UploadProductViewRequestSchema.safeParse({ characterName: ' ' }).success).toBe(false)
    expect(
      UploadProductViewRequestSchema.safeParse({
        characterName: '角'.repeat(VIDEO_MAX_CHARACTER_NAME + 1),
      }).success,
    ).toBe(false)
  })

  it('回选历史版本需要合法 id', () => {
    expect(SelectProductViewRequestSchema.safeParse({ viewId: item.id }).success).toBe(true)
    expect(SelectProductViewRequestSchema.safeParse({ viewId: 'bad' }).success).toBe(false)
  })

  it('单个版本与按角色分组的设定图集合的合法与非法样例', () => {
    expect(ProductViewItemSchema.safeParse(item).success).toBe(true)
    expect(ProductViewItemSchema.safeParse({ ...item, status: 'unknown' }).success).toBe(false)
    expect(ProductViewItemSchema.safeParse({ ...item, source: 'ai' }).success).toBe(false)
    expect(ProductViewItemSchema.safeParse({ ...item, characterName: '' }).success).toBe(false)
    const set = {
      generationId: item.generationId,
      characters: [{ characterName: '林晚', current: item, history: [item], confirmed: false }],
      confirmed: false,
      confirmedAt: null,
      running: true,
    }
    expect(ProductViewSetSchema.safeParse(set).success).toBe(true)
    expect(ProductViewSetSchema.safeParse({ ...set, characters: [] }).success).toBe(true)
    expect(
      ProductViewSetSchema.safeParse({
        ...set,
        characters: [{ characterName: '林晚', current: null, history: [], confirmed: false }],
      }).success,
    ).toBe(true)
    expect(ProductViewSetSchema.safeParse({ ...set, characters: '林晚' }).success).toBe(false)
    expect(
      ProductViewSetSchema.safeParse({
        ...set,
        characters: [{ ...set.characters[0], confirmed: 'yes' }],
      }).success,
    ).toBe(false)
  })
})
