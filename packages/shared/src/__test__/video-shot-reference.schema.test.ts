/**
 * @file 分镜参考图 schema 测试
 * @description 验证分镜参考图角色枚举取值、带 role 的单个结构与上传/生成表单与路径参数 schema 对合法与非法样例的校验结果，保证前后端契约稳定。
 */
import { describe, expect, it } from 'vitest'
import {
  ShotReferenceRole,
  UpsertVideoShotReferenceRequestSchema,
  VideoShotReferenceParamSchema,
  VideoShotReferenceSchema,
} from '../index'

const VALID = {
  id: '00000000-0000-4000-8000-000000000001',
  generationId: '00000000-0000-4000-8000-000000000002',
  shotIndex: 0,
  role: 'first_frame',
  source: 'user',
  status: 'succeeded',
  mediaUrl: '/api/v1/video-generations/x/shot-references/y/image',
  error: null,
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
}

describe('ShotReferenceRole', () => {
  it('只包含首帧与参考图两种角色', () => {
    expect(ShotReferenceRole.FIRST_FRAME).toBe('first_frame')
    expect(ShotReferenceRole.REFERENCE).toBe('reference')
    expect(Object.values(ShotReferenceRole)).toEqual(['first_frame', 'reference'])
  })
})

describe('VideoShotReferenceSchema', () => {
  it('接受带 role 的分镜参考图，reference 与 first_frame 都是合法角色', () => {
    expect(VideoShotReferenceSchema.parse(VALID).role).toBe('first_frame')
    expect(VideoShotReferenceSchema.parse({ ...VALID, role: 'reference' }).role).toBe('reference')
  })

  it('拒绝缺失或未知的 role', () => {
    const { role: _role, ...withoutRole } = VALID
    expect(VideoShotReferenceSchema.safeParse(withoutRole).success).toBe(false)
    expect(VideoShotReferenceSchema.safeParse({ ...VALID, role: 'cover' }).success).toBe(false)
  })
})

describe('UpsertVideoShotReferenceRequestSchema', () => {
  it('接受首帧或参考图角色，拒绝未知角色与缺失角色', () => {
    expect(UpsertVideoShotReferenceRequestSchema.parse({ role: 'first_frame' })).toEqual({
      role: 'first_frame',
    })
    expect(UpsertVideoShotReferenceRequestSchema.parse({ role: 'reference' })).toEqual({
      role: 'reference',
    })
    expect(UpsertVideoShotReferenceRequestSchema.safeParse({}).success).toBe(false)
    expect(UpsertVideoShotReferenceRequestSchema.safeParse({ role: 'logo' }).success).toBe(false)
  })
})

describe('VideoShotReferenceParamSchema', () => {
  it('校验生成任务 id 与分镜参考图 id 都是 uuid', () => {
    expect(
      VideoShotReferenceParamSchema.parse({
        id: '00000000-0000-4000-8000-000000000002',
        referenceId: '00000000-0000-4000-8000-000000000001',
      }),
    ).toEqual({
      id: '00000000-0000-4000-8000-000000000002',
      referenceId: '00000000-0000-4000-8000-000000000001',
    })
    expect(
      VideoShotReferenceParamSchema.safeParse({ id: 'nope', referenceId: 'also-nope' }).success,
    ).toBe(false)
  })
})