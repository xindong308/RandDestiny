/**
 * @file 视频模块领域事件
 * @description 视频模块对外发布的事件定义：生成任务的脚本“落定”（写完并完成 Bot 校验、不再自动修订，可以渲染）或脚本生成失败时发布。事件只在执行脚本与校验的 worker 进程内发布，订阅方需注册在同一进程；订阅方失败不影响视频流程。
 */

export const VideoEvent = {
  SCRIPT_SETTLED: 'video.script.settled',
} as const

export interface VideoScriptSettledEvent {
  generationId: string
  /** 脚本生成失败的原因；为 null 表示脚本已写完且不再自动修订，可以渲染 */
  error: string | null
}
