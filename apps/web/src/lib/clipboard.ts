/**
 * @file 剪贴板写入
 * @description 封装浏览器剪贴板写入：成功返回 true，剪贴板不可用或写入失败返回 false，由调用方决定回退提示（如让用户手动选中复制）。
 */

/** 把文本写入剪贴板；剪贴板 API 不可用或写入失败时返回 false，不抛错 */
export async function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}