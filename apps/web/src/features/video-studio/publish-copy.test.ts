/**
 * @file 发布文案展示与编辑请求测试
 * @description 覆盖发布文本拼接，以及发布文案表单的规范化与校验提示。
 */
import { VIDEO_MAX_HASHTAGS } from '@knowframe/shared'
import { describe, expect, it } from 'vitest'
import { buildPublishCopyRequest, formatPublishText } from './publish-copy'

describe('formatPublishText', () => {
  it('文案与 Hashtag 之间空一行，缺任一项时只输出另一项', () => {
    expect(formatPublishText(' 新品上市 ', ['#a', '#b'])).toBe('新品上市\n\n#a #b')
    expect(formatPublishText(null, ['#a'])).toBe('#a')
    expect(formatPublishText('文案', [])).toBe('文案')
  })
})

describe('buildPublishCopyRequest', () => {
  it('Hashtag 补 # 并忽略大小写去重', () => {
    expect(
      buildPublishCopyRequest({ publishCopy: ' 文案 ', hashtags: ['Tech', '#tech', '降噪'] }),
    ).toEqual({ ok: true, value: { publishCopy: '文案', hashtags: ['#Tech', '#降噪'] } })
  })

  it('Hashtag 含空格或超过上限时给出提示', () => {
    expect(buildPublishCopyRequest({ publishCopy: '', hashtags: ['a b'] })).toEqual({
      ok: false,
      error: '无效的 Hashtag：a b',
    })
    const many = Array.from({ length: VIDEO_MAX_HASHTAGS + 1 }, (_, i) => `t${i}`)
    expect(buildPublishCopyRequest({ publishCopy: '', hashtags: many })).toMatchObject({
      ok: false,
    })
  })
})
