/**
 * @file 视频工作室请求函数测试
 * @description 用替身 request 验证镜头素材人工处置请求的路径、方法与共享 schema；不发起真实请求。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VideoClipListSchema } from '@knowframe/shared'
import { abandonVideoClip } from './video-studio.api'

const requestMock = vi.fn()

vi.mock('@/lib/request', () => ({
  request: (...args: unknown[]) => requestMock(...args),
}))

describe('视频工作室请求函数', () => {
  beforeEach(() => {
    requestMock.mockReset()
  })

  it('人工处置结果未知的素材使用 POST 与素材列表 schema', async () => {
    requestMock.mockImplementation(async () => [])
    await expect(abandonVideoClip('g1', 'c1')).resolves.toEqual([])
    expect(requestMock).toHaveBeenCalledWith('/video-generations/g1/clips/c1/abandon', {
      method: 'POST',
      schema: VideoClipListSchema,
    })
  })
})
