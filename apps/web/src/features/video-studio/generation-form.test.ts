/**
 * @file 生成表单取值与提交数据测试
 * @description 覆盖初始值（想法模式、题材默认值与 180 秒默认时长、画幅留空）、切换剧本来源时的字段互斥、剧本长度截断与「想法/剧本/图片至少一项」校验，以及 multipart 表单字段的构造（剧本模式只发 userScript，想法模式发题材字段）。
 */
import { DramaGenreId, VIDEO_MAX_USER_SCRIPT } from '@knowframe/shared'
import { describe, expect, it } from 'vitest'
import {
  buildGenerationFormData,
  clampUserScript,
  decodeUserScript,
  GENERATION_MODE_OPTIONS,
  type GenerationFormValues,
  getModeSwitchValues,
  INITIAL_GENERATION_VALUES,
  validateGenerationValues,
} from './generation-form'

const IDEA_VALUES: GenerationFormValues = { ...INITIAL_GENERATION_VALUES, aspectRatio: '9:16' }
const SCRIPT_VALUES: GenerationFormValues = {
  ...IDEA_VALUES,
  mode: 'script',
  inputText: undefined,
  userScript: '第一场 咖啡店 日\n林小满：你还在等我？',
  genreId: undefined,
  mood: undefined,
  narrativePerson: undefined,
  pace: undefined,
  coreConflict: undefined,
  ctaId: undefined,
}
const DRAMA_ONLY_FIELDS = ['genreId', 'mood', 'narrativePerson', 'pace', 'ctaId', 'coreConflict']

describe('INITIAL_GENERATION_VALUES', () => {
  it('默认想法模式：都市情感题材，选项取题材默认值，时长默认 180 秒，画幅留空', () => {
    expect(INITIAL_GENERATION_VALUES.mode).toBe('idea')
    expect(INITIAL_GENERATION_VALUES.genreId).toBe(DramaGenreId.URBAN_ROMANCE)
    expect(INITIAL_GENERATION_VALUES.mood).toBe('heartwarming')
    expect(INITIAL_GENERATION_VALUES.narrativePerson).toBe('third')
    expect(INITIAL_GENERATION_VALUES.pace).toBe('moderate')
    expect(INITIAL_GENERATION_VALUES.ctaId).toBe('comment')
    expect(INITIAL_GENERATION_VALUES.visualStyle).toBe('电影感')
    expect(INITIAL_GENERATION_VALUES.durationSec).toBe(180)
    expect(INITIAL_GENERATION_VALUES.aspectRatio).toBeUndefined()
    expect(INITIAL_GENERATION_VALUES.userScript).toBeUndefined()
  })

  it('剧本来源只有 AI 生成剧本与我上传剧本两项', () => {
    expect(GENERATION_MODE_OPTIONS.map(option => option.value)).toEqual(['idea', 'script'])
  })
})

describe('getModeSwitchValues', () => {
  it('切到我上传剧本时清空创作想法与短剧题材字段，成片设置保持不变', () => {
    const values = getModeSwitchValues('script')
    expect(values.inputText).toBeUndefined()
    for (const field of DRAMA_ONLY_FIELDS) expect(values).toHaveProperty(field, undefined)
    expect(values).not.toHaveProperty('visualStyle')
    expect(values).not.toHaveProperty('aspectRatio')
    expect(values).not.toHaveProperty('durationSec')
  })

  it('切回 AI 生成剧本时清空剧本并按默认题材预填题材选项，保留用户已选画面风格', () => {
    const values = getModeSwitchValues('idea')
    expect(values.userScript).toBeUndefined()
    expect(values.genreId).toBe(DramaGenreId.URBAN_ROMANCE)
    expect(values.mood).toBe('heartwarming')
    expect(values.narrativePerson).toBe('third')
    expect(values.pace).toBe('moderate')
    expect(values.ctaId).toBe('comment')
    // 画面风格可能已被用户手动填写，切换剧本来源时不应覆盖
    expect(values).not.toHaveProperty('visualStyle')
  })
})

describe('clampUserScript', () => {
  it('未超过上限时原样返回', () => {
    expect(clampUserScript('第一场 咖啡店 日')).toEqual({
      text: '第一场 咖啡店 日',
      truncated: false,
    })
    expect(clampUserScript('字'.repeat(VIDEO_MAX_USER_SCRIPT))).toEqual({
      text: '字'.repeat(VIDEO_MAX_USER_SCRIPT),
      truncated: false,
    })
  })

  it('超过上限时截断到上限长度并标记', () => {
    const result = clampUserScript('剧'.repeat(VIDEO_MAX_USER_SCRIPT + 10))
    expect(result.truncated).toBe(true)
    expect(result.text).toHaveLength(VIDEO_MAX_USER_SCRIPT)
  })
})

describe('decodeUserScript', () => {
  it('UTF-8 剧本原样解码', () => {
    const text = '第一场 咖啡店 日\n林小满：你还在等我？'
    expect(decodeUserScript(new TextEncoder().encode(text))).toBe(text)
  })

  it('GBK 编码的中文剧本不会变成乱码', () => {
    // “中文”的 GBK 字节，按 UTF-8 严格解码必然失败
    expect(decodeUserScript(new Uint8Array([0xd6, 0xd0, 0xce, 0xc4]))).toBe('中文')
  })
})

describe('validateGenerationValues', () => {
  it('想法模式：创作想法、剧本与参考图片至少提供一项', () => {
    expect(validateGenerationValues({ ...IDEA_VALUES, inputText: '  ' }, false)).toContain(
      '创作想法',
    )
    expect(
      validateGenerationValues({ ...IDEA_VALUES, inputText: '校园悬疑' }, false),
    ).toBeUndefined()
    expect(validateGenerationValues({ ...IDEA_VALUES, inputText: '  ' }, true)).toBeUndefined()
  })

  it('剧本模式：剧本或参考图片至少提供一项', () => {
    const blank = { ...SCRIPT_VALUES, userScript: '  ' }
    expect(validateGenerationValues(blank, false)).toContain('剧本')
    expect(validateGenerationValues(blank, true)).toBeUndefined()
    expect(validateGenerationValues(SCRIPT_VALUES, false)).toBeUndefined()
  })

  it('只校验当前模式的字段，另一模式的残留文本不算已填写', () => {
    // 切换模式后 Ant Design 仍保留旧字段值，当前模式为空时必须拦下
    expect(
      validateGenerationValues(
        { ...SCRIPT_VALUES, userScript: '  ', inputText: '旧的想法' },
        false,
      ),
    ).toContain('剧本')
    expect(
      validateGenerationValues({ ...IDEA_VALUES, inputText: '  ', userScript: '旧的剧本' }, false),
    ).toContain('创作想法')
  })
})

describe('buildGenerationFormData', () => {
  it('想法模式：发送创作想法与题材字段，不发送剧本', () => {
    const form = buildGenerationFormData(
      {
        ...IDEA_VALUES,
        inputText: ' 转学生发现教室每晚消失一个人 ',
        visualStyle: ' 电影感 ',
        coreConflict: ' 教室每晚消失一个人 ',
      },
      undefined,
    )
    expect(form.get('inputText')).toBe('转学生发现教室每晚消失一个人')
    expect(form.get('genreId')).toBe(DramaGenreId.URBAN_ROMANCE)
    expect(form.get('mood')).toBe('heartwarming')
    expect(form.get('narrativePerson')).toBe('third')
    expect(form.get('pace')).toBe('moderate')
    expect(form.get('ctaId')).toBe('comment')
    expect(form.get('coreConflict')).toBe('教室每晚消失一个人')
    expect(form.get('visualStyle')).toBe('电影感')
    expect(form.get('aspectRatio')).toBe('9:16')
    expect(form.get('durationSec')).toBe('180')
    expect(form.has('userScript')).toBe(false)
    expect(form.has('mode')).toBe(false)
  })

  it('剧本模式：只发送去除空白的剧本，不发送创作想法与题材字段', () => {
    const form = buildGenerationFormData(
      { ...SCRIPT_VALUES, userScript: ' 第一场 咖啡店 日\n林小满：你还在等我？ ' },
      undefined,
    )
    expect(form.get('userScript')).toBe('第一场 咖啡店 日\n林小满：你还在等我？')
    expect(form.has('inputText')).toBe(false)
    for (const field of DRAMA_ONLY_FIELDS) expect(form.has(field)).toBe(false)
    expect(form.get('visualStyle')).toBe('电影感')
  })

  it('想法模式：空白核心冲突不发送，缺失的题材选项按题材默认值补全', () => {
    const form = buildGenerationFormData(
      {
        ...IDEA_VALUES,
        genreId: DramaGenreId.SUSPENSE_TWIST,
        mood: undefined,
        narrativePerson: undefined,
        ctaId: undefined,
        coreConflict: '  ',
      },
      undefined,
    )
    expect(form.get('mood')).toBe('suspense')
    expect(form.get('narrativePerson')).toBe('third')
    expect(form.get('ctaId')).toBe('comment')
    expect(form.has('coreConflict')).toBe(false)
  })

  it('未选择画幅时不发送 aspectRatio，由表单必填校验拦截', () => {
    const form = buildGenerationFormData({ ...IDEA_VALUES, aspectRatio: undefined }, undefined)
    expect(form.has('aspectRatio')).toBe(false)
  })

  it('附带去除空白的文案与图片文件', () => {
    const blob = new Blob(['x'], { type: 'image/jpeg' })
    const form = buildGenerationFormData(
      { ...IDEA_VALUES, inputText: ' 校园悬疑短剧 ' },
      { blob, name: 'image.jpg' },
    )
    expect(form.get('inputText')).toBe('校园悬疑短剧')
    const image = form.get('image')
    expect(image).toBeInstanceOf(Blob)
    expect((image as File).name).toBe('image.jpg')
  })
})
