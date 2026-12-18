/**
 * @file 角色设定图展示规则测试
 * @description 覆盖按角色分组的最新版本与可回选版本、缺图角色清单、确认条件与原因（任一角色缺图、全部确认）、轮询判断、生成开始时间与等待时长文案、按角色名取形象描述的「有描述 / 空描述 / 角色不存在」情况，以及上传图片校验与表单构造（带角色名）。
 */
import type {
  ProductViewCharacter,
  ProductViewItem,
  ProductViewSet,
  VideoCharacter,
} from '@knowframe/shared'
import { VIDEO_MAX_IMAGE_BYTES } from '@knowframe/shared'
import { describe, expect, it } from 'vitest'
import {
  buildViewUploadForm,
  characterPersona,
  checkConfirmable,
  formatWaited,
  hasPersona,
  isCharacterGenerating,
  latestAttempt,
  missingCharacters,
  runningSince,
  selectableVersions,
  shouldPollProductViews,
  validateViewImage,
} from './product-views'

const GENERATION_ID = '00000000-0000-4000-8000-000000000001'

const item = (id: string, patch: Partial<ProductViewItem> = {}): ProductViewItem => ({
  id: `00000000-0000-4000-8000-00000000010${id}`,
  generationId: GENERATION_ID,
  characterName: '林小满',
  status: 'succeeded',
  source: 'generated',
  note: null,
  engine: 'agy',
  error: null,
  imageUrl: `/api/v1/img/${id}`,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...patch,
})

const sheet = item('1')

const character = (
  name: string,
  history: ProductViewItem[],
  confirmed = false,
): ProductViewCharacter => ({
  characterName: name,
  current: history.find(item => item.imageUrl) ?? null,
  history,
  confirmed,
})

const SET: ProductViewSet = {
  generationId: GENERATION_ID,
  characters: [character('林小满', [sheet])],
  confirmed: false,
  confirmedAt: null,
  running: false,
}

describe('latestAttempt / selectableVersions', () => {
  it('每组最新版本取历史第一条，可回选的只含有图片的版本', () => {
    const retry = item('2', { status: 'failed', imageUrl: null, error: 'boom' })
    const group = character('林小满', [retry, sheet])
    expect(latestAttempt(group)?.status).toBe('failed')
    expect(selectableVersions(group).map(v => v.id)).toEqual([sheet.id])
    expect(latestAttempt(character('林小满', []))).toBeNull()
  })
})

describe('checkConfirmable', () => {
  it('每个角色都有图且未确认时可以确认', () => {
    expect(checkConfirmable(SET)).toEqual({ ok: true })
  })

  it('生成中、没有角色、任一角色缺图或已确认时给出原因', () => {
    expect(checkConfirmable({ ...SET, running: true })).toEqual({
      ok: false,
      reason: '设定图生成中，完成后再确认',
    })
    expect(checkConfirmable({ ...SET, characters: [] })).toEqual({
      ok: false,
      reason: '脚本还没有产出角色',
    })
    const missing = character('陈默', [])
    expect(
      checkConfirmable({ ...SET, characters: [character('林小满', [sheet]), missing] }),
    ).toEqual({ ok: false, reason: '还缺 1 个角色的设定图：陈默' })
    const noImage = character('林小满', [item('3', { imageUrl: null })])
    expect(checkConfirmable({ ...SET, characters: [noImage] })).toMatchObject({ ok: false })
    expect(checkConfirmable({ ...SET, confirmed: true })).toEqual({
      ok: false,
      reason: '全部角色设定图已确认',
    })
  })
})

describe('missingCharacters', () => {
  it('只列出还没有可用设定图的角色，保持脚本中的顺序', () => {
    expect(missingCharacters(SET)).toEqual([])
    expect(
      missingCharacters({
        ...SET,
        characters: [
          character('陈默', []),
          character('林小满', [sheet]),
          character('周野', [item('4', { imageUrl: null })]),
        ],
      }),
    ).toEqual(['陈默', '周野'])
  })
})

describe('shouldPollProductViews', () => {
  it('生成任务执行中、设定图生成中或任一角色有未完成的版本时轮询', () => {
    expect(shouldPollProductViews(undefined, true)).toBe(true)
    expect(shouldPollProductViews(undefined, false)).toBe(false)
    expect(shouldPollProductViews({ ...SET, running: true }, false)).toBe(true)
    expect(
      shouldPollProductViews(
        {
          ...SET,
          characters: [character('林小满', [item('5', { status: 'pending', imageUrl: null })])],
        },
        false,
      ),
    ).toBe(true)
    expect(shouldPollProductViews(SET, false)).toBe(false)
  })
})

describe('isCharacterGenerating', () => {
  it('只看该角色最新版本，整轮生成中不影响已完成的角色卡片', () => {
    const pending = item('6', { status: 'pending', imageUrl: null })
    expect(isCharacterGenerating(SET, character('林小满', [pending]))).toBe(true)
    expect(isCharacterGenerating(SET, character('林小满', [sheet]))).toBe(false)
    // 整轮进度由 set.running 在页面顶部提示，不再给每个角色都标记生成中
    expect(isCharacterGenerating({ ...SET, running: true }, character('林小满', [sheet]))).toBe(
      false,
    )
  })
})

describe('runningSince / formatWaited', () => {
  it('取未完成版本中最早的创建时间（跨角色），没有未完成的返回 undefined', () => {
    const later = item('7', { status: 'running', createdAt: '2026-01-01T00:05:00.000Z' })
    const earlier = item('8', {
      status: 'pending',
      imageUrl: null,
      createdAt: '2026-01-01T00:03:00.000Z',
    })
    const set = {
      ...SET,
      characters: [character('林小满', [later, sheet]), character('陈默', [earlier])],
    }
    expect(runningSince(set)).toBe(earlier.createdAt)
    expect(runningSince(SET)).toBeUndefined()
    expect(runningSince(undefined)).toBeUndefined()
  })

  it('超过一分钟按分秒显示', () => {
    expect(formatWaited(42)).toBe('42 秒')
    expect(formatWaited(754)).toBe('12 分 34 秒')
  })
})

describe('validateViewImage / buildViewUploadForm', () => {
  it('只接受支持的格式与大小', () => {
    expect(validateViewImage({ type: 'image/png', size: 100 })).toBeNull()
    expect(validateViewImage({ type: 'image/gif', size: 100 })).toContain('PNG')
    expect(validateViewImage({ type: 'image/jpeg', size: VIDEO_MAX_IMAGE_BYTES + 1 })).toContain(
      '不能超过',
    )
  })

  it('图片放在 image 字段，角色名放在 characterName 字段', () => {
    const blob = new Blob(['x'], { type: 'image/png' })
    const form = buildViewUploadForm(blob, '林小满')
    expect(form.get('image')).toBeInstanceOf(Blob)
    expect(form.get('characterName')).toBe('林小满')
  })
})

const videoCharacter = (name: string, persona: string): VideoCharacter => ({
  name,
  persona,
  imageUrl: null,
})

describe('characterPersona / hasPersona', () => {
  const characters = [videoCharacter('林小满', '温柔善良，出身书香门第'), videoCharacter('陈默', '')]

  it('有描述时按角色名返回原文并判定为已填写，空描述判定为未填写', () => {
    expect(characterPersona(characters, '林小满')).toBe('温柔善良，出身书香门第')
    expect(hasPersona(characterPersona(characters, '林小满'))).toBe(true)
    expect(characterPersona(characters, '陈默')).toBe('')
    expect(hasPersona(characterPersona(characters, '陈默'))).toBe(false)
  })

  it('角色不存在返回 undefined，视为未填写', () => {
    expect(characterPersona(characters, '周野')).toBeUndefined()
    expect(hasPersona(characterPersona(characters, '周野'))).toBe(false)
  })
})
