/**
 * @file 短剧测试夹具
 * @description 提供短剧配置构造函数，供脚本提示词、校验材料与处理器测试使用。
 */
import {
  resolveVideoDramaOptions,
  type VideoDramaOptions,
  type VideoDramaOptionsInput,
} from '@knowframe/shared'

export function dramaOptions(input: VideoDramaOptionsInput): VideoDramaOptions {
  return resolveVideoDramaOptions(input)
}
