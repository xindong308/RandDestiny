/**
 * @file 角色设定图任务纯函数测试
 * @description 验证设定图队列的确定性 jobId 与存储 key、“已确认”的判定（剧情的每个角色都已选用设定图且与确认时一致，没有角色的任务视为无需确认）、角色设定说明拼接，以及从存储读取图片时的缺失与格式校验。
 */
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import {
  characterDescriptionOf,
  isProductViewsConfirmed,
  PRODUCT_SHEET_VIEW,
  productViewJobId,
  productViewStorageKey,
  readStoredImage,
} from '../views/product-view.jobs'
import { PNG_BYTES } from './video-studio.fakes'

const characters = [{ name: '林小满' }, { name: '陈默' }]

describe('product-view.jobs', () => {
  it('jobId 与存储 key 由生成任务 id、版本号与图片 id 确定', () => {
    expect(productViewJobId('gen-1', 3)).toBe('gen-1-views-3')
    expect(productViewStorageKey('gen-1', 'item-1', 'webp')).toBe(
      'video-studio/generations/gen-1/characters/item-1.webp',
    )
  })

  it('剧情的每个角色都选用设定图且与确认时一致才算已确认', () => {
    expect(PRODUCT_SHEET_VIEW).toBe('sheet')
    // 没有角色的任务不需要设定图
    expect(isProductViewsConfirmed([], {}, {})).toBe(true)
    expect(isProductViewsConfirmed([], null, null)).toBe(true)
    expect(isProductViewsConfirmed(characters, {}, {})).toBe(false)
    expect(isProductViewsConfirmed(characters, null, null)).toBe(false)
    expect(isProductViewsConfirmed([{ name: '林小满' }], { 林小满: 'a' }, {})).toBe(false)
    expect(isProductViewsConfirmed([{ name: '林小满' }], { 林小满: 'a' }, null)).toBe(false)
    expect(isProductViewsConfirmed([{ name: '林小满' }], { 林小满: 'a' }, { 林小满: 'a' })).toBe(
      true,
    )
    expect(isProductViewsConfirmed([{ name: '林小满' }], { 林小满: 'a' }, { 林小满: 'b' })).toBe(
      false,
    )
    expect(
      isProductViewsConfirmed(characters, { 林小满: 'a', 陈默: 'b' }, { 林小满: 'a', 陈默: 'b' }),
    ).toBe(true)
    expect(isProductViewsConfirmed(characters, { 林小满: 'a', 陈默: 'b' }, { 林小满: 'a' })).toBe(
      false,
    )
    // 确认后有角色缺失选用（如改写脚本新增角色）视为未确认
    expect(isProductViewsConfirmed(characters, { 林小满: 'a' }, { 林小满: 'a' })).toBe(false)
  })

  it('角色设定说明拼接角色名、人设与非空的标题、文案与参考图片描述', () => {
    const generation = {
      characters: [{ name: '林小满', persona: '转学生，好奇心重' }],
      title: '消失的晚自习',
      inputText: '校园悬疑',
      imageDescription: '走廊',
    }
    expect(characterDescriptionOf(generation, '林小满')).toBe(
      '角色名：林小满\n角色人设：转学生，好奇心重\n短剧标题：消失的晚自习\n用户文案：校园悬疑\n参考图片描述：走廊',
    )
    expect(
      characterDescriptionOf(
        {
          characters: [{ name: '林小满', persona: '' }],
          title: null,
          inputText: '校园悬疑',
          imageDescription: '',
        },
        '林小满',
      ),
    ).toBe('角色名：林小满\n用户文案：校园悬疑')
    expect(
      characterDescriptionOf(
        {
          characters: [{ name: '林小满', persona: '' }],
          title: null,
          inputText: null,
          imageDescription: null,
        },
        '林小满',
      ),
    ).toBe('角色名：林小满')
  })

  it('从存储读取图片并识别扩展名，缺失或不是图片时报错', async () => {
    const storage = new MockStorageAdapter()
    await storage.put({ key: 'a.png', body: PNG_BYTES, contentType: 'image/png' })
    await storage.put({
      key: 'b.txt',
      body: Buffer.from('not an image'),
      contentType: 'text/plain',
    })
    expect(await readStoredImage(storage, 'a.png')).toEqual({ bytes: PNG_BYTES, extension: 'png' })
    await expect(readStoredImage(storage, 'missing.png')).rejects.toThrow('图片不存在')
    await expect(readStoredImage(storage, 'b.txt')).rejects.toThrow('格式无法识别')
  })
})
