/**
 * @file 剪贴板写入测试
 * @description 覆盖剪贴板写入成功、写入失败与剪贴板 API 不可用三种情况，确认 copyText 只在成功时返回 true。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText } from './clipboard'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('copyText', () => {
  it('写入成功返回 true 并写入原文', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await expect(copyText('温柔善良')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('温柔善良')
  })

  it('写入失败返回 false', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })
    await expect(copyText('温柔善良')).resolves.toBe(false)
  })

  it('剪贴板不可用返回 false', async () => {
    vi.stubGlobal('navigator', {})
    await expect(copyText('温柔善良')).resolves.toBe(false)
  })
})