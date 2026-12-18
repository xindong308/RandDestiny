/**
 * @file 分镜参考图展示规则测试
 * @description 验证按镜头与角色取首帧/参考图、参考图数量与进度提示、生成中状态判断、轮询条件、上传表单（含 role）构造与状态元信息覆盖。
 */
import { describe, expect, it } from 'vitest'
import {
  ShotReferenceRole,
  ShotReferenceSource,
  ShotReferenceStatus,
  type VideoShotReference,
  VIDEO_MAX_SHOT_REFERENCES,
} from '@knowframe/shared'
import {
  buildShotReferenceUploadForm,
  canAddShotReference,
  isShotReferenceGenerating,
  SHOT_REFERENCE_STATUS_META,
  shotFirstFrameOf,
  shotReferenceCountOf,
  shotReferenceImagesOf,
  shouldPollShotReferences,
} from './shot-references'

const reference = (
  shotIndex: number,
  status: VideoShotReference['status'],
  role: VideoShotReference['role'] = ShotReferenceRole.REFERENCE,
  mediaUrl: string | null = null,
  createdAt = '2026-12-18T00:00:00.000Z',
): VideoShotReference => ({
  id: '00000000-0000-4000-8000-000000000000',
  generationId: '10000000-0000-4000-8000-000000000000',
  shotIndex,
  role,
  source: ShotReferenceSource.AI,
  status,
  mediaUrl,
  error: null,
  createdAt,
  updatedAt: createdAt,
})

describe('分镜参考图展示规则', () => {
  it('按角色取首帧与参考图，参考图按创建时间正序', () => {
    const list = [
      reference(1, 'succeeded', ShotReferenceRole.REFERENCE, '/img/ref-2', '2026-12-18T00:00:02Z'),
      reference(1, 'succeeded', ShotReferenceRole.FIRST_FRAME, '/img/frame'),
      reference(1, 'succeeded', ShotReferenceRole.REFERENCE, '/img/ref-1', '2026-12-18T00:00:01Z'),
      reference(3, 'failed'),
    ]
    expect(shotFirstFrameOf(list, 1)?.mediaUrl).toBe('/img/frame')
    expect(shotFirstFrameOf(list, 3)).toBeUndefined()
    expect(shotReferenceImagesOf(list, 1).map(item => item.mediaUrl)).toEqual([
      '/img/ref-1',
      '/img/ref-2',
    ])
    expect(shotReferenceImagesOf([], 0)).toEqual([])
  })

  it('统计已有首帧与参考图总数并判定是否还能新增', () => {
    const list = [
      reference(0, 'succeeded', ShotReferenceRole.FIRST_FRAME),
      reference(0, 'succeeded'),
      reference(0, 'failed'),
    ]
    expect(shotReferenceCountOf(list, 0)).toBe(VIDEO_MAX_SHOT_REFERENCES)
    expect(canAddShotReference(list, 0)).toBe(false)
    expect(canAddShotReference(list, 1)).toBe(true)
    expect(canAddShotReference([], 0)).toBe(true)
  })

  it('只有排队或生成中算作仍在生成', () => {
    expect(isShotReferenceGenerating(reference(0, 'pending'))).toBe(true)
    expect(isShotReferenceGenerating(reference(0, 'running'))).toBe(true)
    expect(isShotReferenceGenerating(reference(0, 'none'))).toBe(false)
    expect(isShotReferenceGenerating(reference(0, 'succeeded', ShotReferenceRole.REFERENCE, '/img'))).toBe(false)
    expect(isShotReferenceGenerating(reference(0, 'failed'))).toBe(false)
  })

  it('有任意镜头还在生成时需要轮询', () => {
    expect(shouldPollShotReferences(undefined)).toBe(false)
    expect(shouldPollShotReferences([])).toBe(false)
    expect(shouldPollShotReferences([reference(0, 'succeeded', ShotReferenceRole.REFERENCE, '/img')])).toBe(false)
    expect(shouldPollShotReferences([reference(0, 'failed'), reference(1, 'running')])).toBe(true)
  })

  it('上传表单带 image 与 role 字段，便于服务端以 multipart 解析', () => {
    const file = new Blob(['x'], { type: 'image/png' })
    const form = buildShotReferenceUploadForm(file, ShotReferenceRole.FIRST_FRAME)
    const image = form.get('image')
    expect(image).toBeInstanceOf(Blob)
    expect((image as Blob).type).toBe('image/png')
    expect(form.get('role')).toBe(ShotReferenceRole.FIRST_FRAME)
  })

  it('状态元信息覆盖全部状态', () => {
    for (const status of Object.values(ShotReferenceStatus))
      expect(SHOT_REFERENCE_STATUS_META[status].label).toBeTruthy()
  })
})