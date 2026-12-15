/**
 * @file 模型设置接口与 Query hooks
 * @description 封装模型设置的读取、保存与连通性测试。保存成功后用返回值更新缓存并让生成页的模型摘要失效；保存遇到版本冲突时重新拉取最新设置，页面据此重置表单。连通性测试只提交表单值，不改变已保存的配置。
 */
import {
  type ModelConnectionTestRequest,
  ModelConnectionTestResultSchema,
  ModelSettingsViewSchema,
  type UpdateModelSettingsRequest,
} from '@knowframe/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, request } from '@/lib/request'

export const modelSettingsKeys = {
  detail: ['model-settings'] as const,
}

/** 生成页的模型摘要与设置同源（同一后端设置），保存后必须一起刷新；key 由 video-studio 定义，这里按约定复用 */
const VIDEO_STUDIO_META_KEY = ['video-studio', 'meta'] as const

export function useModelSettings() {
  return useQuery({
    queryKey: modelSettingsKeys.detail,
    queryFn: ({ signal }) =>
      request('/model-settings', { schema: ModelSettingsViewSchema, signal }),
  })
}

export function useSaveModelSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateModelSettingsRequest) =>
      request('/model-settings', { method: 'PUT', body, schema: ModelSettingsViewSchema }),
    onSuccess: view => {
      queryClient.setQueryData(modelSettingsKeys.detail, view)
      void queryClient.invalidateQueries({ queryKey: VIDEO_STUDIO_META_KEY })
    },
    onError: error => {
      // 409 说明另一处已保存并递增了版本号，拉到最新设置后才能重试
      if (error instanceof ApiError && error.status === 409)
        void queryClient.invalidateQueries({ queryKey: modelSettingsKeys.detail })
    },
  })
}

export function useTestModelConnection() {
  return useMutation({
    mutationFn: (body: ModelConnectionTestRequest) =>
      request('/model-settings/test', {
        method: 'POST',
        body,
        schema: ModelConnectionTestResultSchema,
      }),
  })
}
