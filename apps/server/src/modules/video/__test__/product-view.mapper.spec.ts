/**
 * @file 角色设定图映射测试
 * @description 验证设定图的对外结构与图片地址、排队或执行中的设定图在任务已不在队列中时显示为已中断的失败，以及按角色分组的设定图集合（每组当前选用唯一、历史按创建时间倒序）、全部角色的确认状态与执行中标记。
 */
import { ProductViewSource, ProductViewStatus } from '@knowframe/shared'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoProductViewEntity } from '../entities/video-product-view.entity'
import {
  INTERRUPTED_MESSAGE,
  productViewImageUrl,
  toProductViewItem,
  toProductViewSet,
} from '../views/product-view.mapper'

const at = (second: number): Date => new Date(Date.UTC(2026, 0, 1, 0, 0, second))

const item = (overrides: Partial<VideoProductViewEntity> = {}): VideoProductViewEntity => ({
  id: 'item-1',
  generationId: 'gen-1',
  characterName: '林小满',
  view: 'sheet',
  source: ProductViewSource.GENERATED,
  round: 1,
  status: ProductViewStatus.SUCCEEDED,
  storageKey: 'k.png',
  contentType: 'image/png',
  sha256: 'a'.repeat(64),
  note: null,
  engine: 'mock',
  error: null,
  createdAt: at(1),
  updatedAt: at(2),
  ...overrides,
})

const generation = (overrides: Partial<VideoGenerationEntity> = {}): VideoGenerationEntity =>
  ({
    id: 'gen-1',
    characters: [{ name: '林小满', persona: '高二插班生', imageUrl: null }],
    productViewIds: {},
    productViewsConfirmedIds: null,
    productViewsConfirmedAt: null,
    productViewRound: 1,
    ...overrides,
  }) as VideoGenerationEntity

describe('toProductViewItem', () => {
  it('映射为对外结构，有存储 key 时给出图片地址', () => {
    expect(toProductViewItem(item(), false)).toEqual({
      id: 'item-1',
      generationId: 'gen-1',
      characterName: '林小满',
      status: ProductViewStatus.SUCCEEDED,
      source: ProductViewSource.GENERATED,
      note: null,
      engine: 'mock',
      error: null,
      imageUrl: productViewImageUrl('gen-1', 'item-1'),
      createdAt: at(1).toISOString(),
      updatedAt: at(2).toISOString(),
    })
    expect(productViewImageUrl('gen-1', 'item-1')).toBe(
      '/api/v1/video-generations/gen-1/product-views/items/item-1/image',
    )
    expect(toProductViewItem(item({ storageKey: null }), false).imageUrl).toBeNull()
    // 迁移前的历史数据没有角色名，展示为通用占位
    expect(toProductViewItem(item({ characterName: '' }), false).characterName).toBe('角色')
  })

  it.each([ProductViewStatus.PENDING, ProductViewStatus.RUNNING])(
    '%s 的设定图在任务仍在队列中时保持原状态，否则显示为已中断的失败',
    status => {
      const entity = item({ status, storageKey: null })
      expect(toProductViewItem(entity, true)).toMatchObject({ status, error: null })
      expect(toProductViewItem(entity, false)).toMatchObject({
        status: ProductViewStatus.FAILED,
        error: INTERRUPTED_MESSAGE,
      })
    },
  )

  it('已结束的设定图不受队列状态影响', () => {
    const failed = item({ status: ProductViewStatus.FAILED, error: '原因' })
    expect(toProductViewItem(failed, false)).toMatchObject({ error: '原因' })
  })
})

describe('toProductViewSet', () => {
  const first = item({ id: 's1', createdAt: at(1) })
  const second = item({ id: 's2', createdAt: at(2) })
  const other = item({ id: 'c1', characterName: '陈默', createdAt: at(3) })

  it('按角色分组给出当前选用、按创建时间倒序的历史与确认状态', () => {
    const set = toProductViewSet(
      generation({
        characters: [
          { name: '林小满', persona: '', imageUrl: null },
          { name: '陈默', persona: '', imageUrl: null },
        ],
        productViewIds: { 林小满: 's1', 陈默: 'c1' },
        productViewsConfirmedIds: { 林小满: 's1', 陈默: 'c1' },
        productViewsConfirmedAt: at(9),
      }),
      [first, second, other],
      false,
    )
    expect(set.characters.map(character => character.characterName)).toEqual(['林小满', '陈默'])
    expect(set.characters[0]).toMatchObject({
      current: { id: 's1' },
      history: [{ id: 's2' }, { id: 's1' }],
      confirmed: true,
    })
    expect(set.characters[1]).toMatchObject({ current: { id: 'c1' }, confirmed: true })
    expect(set).toMatchObject({
      generationId: 'gen-1',
      confirmed: true,
      confirmedAt: at(9).toISOString(),
      running: false,
    })
  })

  it('选用的设定图不在列表中时该角色为空，选用与确认不一致时未确认', () => {
    const set = toProductViewSet(
      generation({
        productViewIds: { 林小满: 'gone' },
        productViewsConfirmedIds: { 林小满: 's1' },
      }),
      [first],
      false,
    )
    expect(set.characters[0]).toMatchObject({ current: null, confirmed: false })
    expect(set.confirmed).toBe(false)
    expect(set.confirmedAt).toBeNull()
  })

  it('缺少角色选用（如改写脚本新增角色）时整体未确认', () => {
    const set = toProductViewSet(
      generation({
        characters: [
          { name: '林小满', persona: '', imageUrl: null },
          { name: '新角色', persona: '', imageUrl: null },
        ],
        productViewIds: { 林小满: 's1' },
        productViewsConfirmedIds: { 林小满: 's1' },
        productViewsConfirmedAt: at(9),
      }),
      [first],
      false,
    )
    expect(set.characters.map(character => [character.characterName, character.current])).toEqual([
      ['林小满', expect.objectContaining({ id: 's1' })],
      ['新角色', null],
    ])
    expect(set.confirmed).toBe(false)
  })

  it('执行中只对当前版本的未完成设定图生效，旧版本的未完成设定图显示为中断', () => {
    const current = item({
      id: 'p2',
      status: ProductViewStatus.PENDING,
      round: 2,
      storageKey: null,
    })
    const stale = item({ id: 'p1', status: ProductViewStatus.RUNNING, round: 1, storageKey: null })
    const set = toProductViewSet(generation({ productViewRound: 2 }), [current, stale], true)
    const byId = new Map(
      set.characters.flatMap(character => character.history.map(view => [view.id, view])),
    )
    expect(set.running).toBe(true)
    expect(byId.get('p2')?.status).toBe(ProductViewStatus.PENDING)
    expect(byId.get('p1')).toMatchObject({
      status: ProductViewStatus.FAILED,
      error: INTERRUPTED_MESSAGE,
    })
  })
})
