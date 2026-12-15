/**
 * @file 生成表单取值与提交数据
 * @description 构造两种剧本来源（AI 生成剧本 / 我上传剧本）的生成请求：想法模式提交创作想法与短剧题材选项，剧本模式只提交剧本原文、不带题材选项，两种模式字段互斥；画幅不设默认值，由用户按成片用途自行选择。同时提供剧本文件的编码解码、长度截断与「想法、剧本、图片至少一项」的校验，不发送投放位置、市场与内容风格。
 */
import {
  DEFAULT_OUTPUT_LANGUAGE,
  DramaGenreId,
  type DramaEndingCtaId,
  type DramaMood,
  type DramaNarrativePerson,
  type DramaPace,
  type OutputLanguage,
  resolveVideoDramaOptions,
  VIDEO_DEFAULT_DURATION_SEC,
  VIDEO_MAX_USER_SCRIPT,
  type VideoAspectRatio,
} from '@knowframe/shared'
import { getDramaPresetDefaults } from './drama-preset-form'

/** 剧本来源：AI 按创作想法写剧本，或用户自备完整剧本只做分镜化 */
export type GenerationMode = 'idea' | 'script'

export const GENERATION_MODE_OPTIONS: { value: GenerationMode; label: string }[] = [
  { value: 'idea', label: 'AI 生成剧本' },
  { value: 'script', label: '我上传剧本' },
]

export interface GenerationFormValues {
  /** 剧本来源，只用于前端切换表单，不发送给服务端 */
  mode: GenerationMode
  outputLanguage: OutputLanguage
  /** 画面风格：预设名称或手动填写；不填时不指定 */
  visualStyle?: string
  /** AI 生成剧本时的创作想法 */
  inputText?: string
  /** 我上传剧本时的剧本原文 */
  userScript?: string
  durationSec: number
  /** 画幅必选，初始不预填 */
  aspectRatio?: VideoAspectRatio
  /** 以下为想法模式的短剧题材字段；未挂载的字段提交时缺失，按题材默认值补全 */
  genreId?: DramaGenreId
  mood?: DramaMood
  narrativePerson?: DramaNarrativePerson
  pace?: DramaPace
  coreConflict?: string
  ctaId?: DramaEndingCtaId
}

export interface ImageAttachment {
  blob: Blob
  name: string
}

const DEFAULT_GENRE_ID = DramaGenreId.URBAN_ROMANCE

export const INITIAL_GENERATION_VALUES: GenerationFormValues = {
  mode: 'idea',
  outputLanguage: DEFAULT_OUTPUT_LANGUAGE,
  inputText: '',
  genreId: DEFAULT_GENRE_ID,
  ...getDramaPresetDefaults(DEFAULT_GENRE_ID),
  durationSec: VIDEO_DEFAULT_DURATION_SEC,
}

/** 切换剧本来源时清空另一模式的字段，想法模式回到默认题材并取该题材的预设值 */
export function getModeSwitchValues(mode: GenerationMode): Partial<GenerationFormValues> {
  if (mode === 'script') {
    return {
      inputText: undefined,
      genreId: undefined,
      mood: undefined,
      narrativePerson: undefined,
      pace: undefined,
      coreConflict: undefined,
      ctaId: undefined,
    }
  }
  const defaults = getDramaPresetDefaults(DEFAULT_GENRE_ID)
  return {
    userScript: undefined,
    genreId: DEFAULT_GENRE_ID,
    mood: defaults.mood,
    narrativePerson: defaults.narrativePerson,
    pace: defaults.pace,
    ctaId: defaults.ctaId,
  }
}

/** 剧本原文按长度上限截断；truncated 为 true 时提示用户只保留了前一部分 */
export function clampUserScript(text: string): { text: string; truncated: boolean } {
  if (text.length <= VIDEO_MAX_USER_SCRIPT) return { text, truncated: false }
  return { text: text.slice(0, VIDEO_MAX_USER_SCRIPT), truncated: true }
}

/**
 * 解码剧本文件内容：先按 UTF-8 严格解码，失败时退回 GB18030
 * —— Windows 记事本另存的旧版中文 .txt 多为 GBK，按 UTF-8 硬读会整篇乱码。
 */
export function decodeUserScript(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      return new TextDecoder('gb18030').decode(bytes)
    } catch {
      return new TextDecoder('utf-8').decode(bytes)
    }
  }
}

/**
 * 创作想法、剧本与参考图片至少提供一项
 * 只检查当前模式对应的字段：Ant Design 的 setFieldsValue 会忽略 undefined，
 * 切换模式后另一模式的旧文本仍留在表单值里，按两种字段取或会放过空提交。
 */
export function validateGenerationValues(
  values: GenerationFormValues,
  hasImage: boolean,
): string | undefined {
  if (hasImage) return undefined
  if (values.mode === 'script') {
    return values.userScript?.trim() ? undefined : '请填写剧本或选择一张参考图片。'
  }
  return values.inputText?.trim() ? undefined : '请填写创作想法或选择一张参考图片。'
}

function appendDramaFields(form: FormData, values: GenerationFormValues): void {
  if (!values.genreId) return
  const drama = resolveVideoDramaOptions({
    genreId: values.genreId,
    mood: values.mood,
    narrativePerson: values.narrativePerson,
    pace: values.pace,
    coreConflict: values.coreConflict,
    ctaId: values.ctaId,
  })
  form.append('genreId', drama.genreId)
  form.append('mood', drama.mood)
  form.append('narrativePerson', drama.narrativePerson)
  form.append('pace', drama.pace)
  form.append('ctaId', drama.ctaId)
  if (drama.coreConflict) form.append('coreConflict', drama.coreConflict)
}

export function buildGenerationFormData(
  values: GenerationFormValues,
  image: ImageAttachment | undefined,
): FormData {
  const form = new FormData()
  const isIdea = values.mode === 'idea'
  const inputText = isIdea ? values.inputText?.trim() : undefined
  if (inputText) form.append('inputText', inputText)
  const userScript = isIdea ? undefined : values.userScript?.trim()
  if (userScript) form.append('userScript', userScript)
  const visualStyle = values.visualStyle?.trim()
  if (visualStyle) form.append('visualStyle', visualStyle)
  form.append('durationSec', String(values.durationSec))
  if (values.aspectRatio) form.append('aspectRatio', values.aspectRatio)
  form.append('outputLanguage', values.outputLanguage)
  if (isIdea) appendDramaFields(form, values)
  if (image) form.append('image', image.blob, image.name)
  return form
}
