/**
 * @file 分镜参考图展示规则测试
 * @description 验证按镜头取参考图、生成中状态判断、轮询条件、上传表单构造与状态元信息覆盖。
 */
import { describe, expect, it } from 'vitest'
import {
  ShotReferenceSource,
  ShotReferenceStatus,
  type VideoShotReference,
} from '@knowframe/shared'
import {
  buildShotReferenceUploadForm,
  isShotReferenceGenerating,
  SHOT_REFERENCE_STATUS_META,
  shotReferenceOf,
  shouldPollShotReferences,
} from './shot-references'

const reference = (
  shotIndex: number,
  status: VideoShotReference['status'],
  mediaUrl: string | null = null,
): VideoShotReference => ({
  id: '00000000-0000-4000-8000-000000000000',
  generationId: '10000000-0000-4000-8000-000000000000',
  shotIndex,
  source: ShotReferenceSource.AI,
  status,
  mediaUrl,
  error: null,
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
})

describe('分镜参考图展示规则', () => {
  it('按镜头取参考图，未生成时返回 undefined', () => {
    const list = [reference(1, 'succeeded', '/img/1'), reference(3, 'failed')]
    expect(shotReferenceOf(list, 1)?.mediaUrl).toBe('/img/1')
    expect(shotReferenceOf(list, 3)?.status).toBe('failed')
    expect(shotReferenceOf(list, 0)).toBeUndefined()
    expect(shotReferenceOf([], 0)).toBeUndefined()
  })

  it('只有排队或生成中算作仍在生成', () => {
    expect(isShotReferenceGenerating(reference(0, 'pending'))).toBe(true)
    expect(isShotReferenceGenerating(reference(0, 'running'))).toBe(true)
    expect(isShotReferenceGenerating(reference(0, 'none'))).toBe(false)
    expect(isShotReferenceGenerating(reference(0, 'succeeded', '/img'))).toBe(false)
    expect(isShotReferenceGenerating(reference(0, 'failed'))).toBe(false)
  })

  it('有任意镜头还在生成时需要轮询', () => {
    expect(shouldPollShotReferences(undefined)).toBe(false)
    expect(shouldPollShotReferences([])).toBe(false)
    expect(shouldPollShotReferences([reference(0, 'succeeded', '/img')])).toBe(false)
    expect(shouldPollShotReferences([reference(0, 'failed'), reference(1, 'running')])).toBe(true)
  })

  it('上传表单带 image 字段，便于服务端以 multipart 解析', () => {
    const file = new Blob(['x'], { type: 'image/png' })
    const form = buildShotReferenceUploadForm(file)
    const image = form.get('image')
    expect(image).toBeInstanceOf(Blob)
    expect((image as Blob).type).toBe('image/png')
  })

  it('状态元信息覆盖全部状态', () => {
    for (const status of Object.values(ShotReferenceStatus))
      expect(SHOT_REFERENCE_STATUS_META[status].label).toBeTruthy()
  })
})