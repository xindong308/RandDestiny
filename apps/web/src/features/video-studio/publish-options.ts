/**
 * @file 成片设置选项与投放位置展示名
 * @description 由共享常量推导生成表单的成片设置选项（输出语言、视频时长、画幅）与画幅展示文案，并提供发布登记里以平台名结尾的投放位置短名；纯函数，不依赖接口。
 */
import {
  OUTPUT_LANGUAGE_OPTIONS,
  VIDEO_DURATION_MAX_SEC,
  VIDEO_DURATION_MIN_SEC,
  VIDEO_DURATION_OPTIONS,
  VideoAspectRatio,
  type OutputLanguage,
} from '@knowframe/shared'

export interface SelectOption<T> {
  value: T
  label: string
}

export const ASPECT_RATIO_LABELS: Record<VideoAspectRatio, string> = {
  [VideoAspectRatio.PORTRAIT]: '竖屏 9:16（抖音/快手）',
  [VideoAspectRatio.LANDSCAPE]: '横屏 16:9（B 站/YouTube）',
  [VideoAspectRatio.SQUARE]: '方屏 1:1',
}

export const ASPECT_RATIO_OPTIONS: SelectOption<VideoAspectRatio>[] = Object.values(
  VideoAspectRatio,
).map(value => ({ value, label: ASPECT_RATIO_LABELS[value] }))

export const LANGUAGE_OPTIONS: SelectOption<OutputLanguage>[] = OUTPUT_LANGUAGE_OPTIONS.map(
  item => ({ value: item.id, label: item.label }),
)

/** 预置时长加上当前取值，限制在允许范围内并升序排列 */
export function buildDurationOptions(current?: number): SelectOption<number>[] {
  const values = new Set<number>(VIDEO_DURATION_OPTIONS)
  if (current !== undefined && Number.isInteger(current)) values.add(current)
  return [...values]
    .filter(sec => sec >= VIDEO_DURATION_MIN_SEC && sec <= VIDEO_DURATION_MAX_SEC)
    .sort((a, b) => a - b)
    .map(sec => ({ value: sec, label: `${sec} 秒` }))
}

/** 投放位置名称通常以平台名开头，和平台名并列展示时去掉重复前缀 */
export function placementShortLabel(platformLabel: string, placementLabel: string): string {
  if (!placementLabel.startsWith(platformLabel)) return placementLabel
  const trimmed = placementLabel
    .slice(platformLabel.length)
    .replace(/^[\s·/-]+/, '')
    .trim()
  return trimmed || placementLabel
}
