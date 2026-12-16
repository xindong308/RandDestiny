/**
 * @file 模型设置接口与 Query hooks
 * @description 封装模型设置的读取、保存、连通性测试与可用模型列表拉取：请求函数单独导出便于测试，hooks 只负责缓存失效与错误分支。保存成功后用返回值更新缓存并让生成页的模型摘要失效；保存遇到版本冲突时重新拉取最新设置。测试与拉取只提交表单值，不改变已保存的配置。
 */
import {
  type ModelConnectionTestRequest,
  ModelConnectionTestResultSchema,
  type ModelConnectionTestResult,
  type ModelListRequest,
  ModelListResultSchema,
  type ModelListResult,
  ModelSettingsViewSchema,
  type ModelSettingsView,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/lib/request'

export const modelSettingsKeys = {
  detail: ['model-settings'] as const,
}

/** 生成页的模型摘要与设置同源（同一后端设置），保存后必须一起刷新；key 由 video-studio 定义，这里按约定复用 */
const VIDEO_STUDIO_META_KEY = ['video-studio', 'meta'] as const

/** 读取模型设置；返回结构由共享 schema 校验后才进入缓存 */
export function fetchModelSettings(signal?: AbortSignal): Promise<ModelSettingsView> {
  return request('/model-settings', { schema: ModelSettingsViewSchema, signal })
}

/** 保存模型设置；版本冲突时由调用方给出刷新提示 */
export function saveModelSettings(body: UpdateModelSettingsRequest): Promise<ModelSettingsView> {
  return request('/model-settings', { method: 'PUT', body, schema: ModelSettingsViewSchema })
}

/** 按条目探测连通性；失败以结果对象返回，不抛错 */
export function testModelConnection(
  body: ModelConnectionTestRequest,
): Promise<ModelConnectionTestResult> {
  return request('/model-settings/test', {
    method: 'POST',
    body,
    schema: ModelConnectionTestResultSchema,
  })
}

/** 拉取可用模型列表；后端失败时返回空列表与原因 */
export function fetchAvailableModels(body: ModelListRequest): Promise<ModelListResult> {
  return request('/model-settings/available-models', {
    method: 'POST',
    body,
    schema: ModelListResultSchema,
  })
}

export function useModelSettings() {
  return useQuery({
    queryKey: modelSettingsKeys.detail,
    queryFn: ({ signal }) => fetchModelSettings(signal),
  })
}

export function useSaveModelSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: saveModelSettings,
    onSuccess: view => {
      queryClient.setQueryData(modelSettingsKeys.detail, view)
      void queryClient.invalidateQueries({ queryKey: VIDEO_STUDIO_META_KEY })
    },
    // 409 时不自动刷新：未保存的编辑由面板保留，由用户点击「重新加载」后再拉取
  })
}

export function useTestModelConnection() {
  return useMutation({ mutationFn: testModelConnection })
}

export function useAvailableModels() {
  return useMutation({ mutationFn: fetchAvailableModels })
}
