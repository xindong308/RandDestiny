/**
 * @file 视频发布接口与 Query hooks
 * @description 封装发布登记（登记一次发布）、发布记录列表与汇总、单条数据趋势与人工填报数据请求；登记或填报后刷新列表、汇总与趋势。
 */
import {
  pageResultSchema,
  type RegisterVideoPublicationRequest,
  type UpdateVideoPublicationMetricsRequest,
  type VideoPublicationListQuery,
  VideoPublicationSchema,
  type VideoPublicationStatsQuery,
  VideoPublicationStatsSchema,
  VideoPublicationTrendSchema,
} from '@knowframe/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/lib/request'

const PublicationPageSchema = pageResultSchema(VideoPublicationSchema)

export type PublicationFilters = VideoPublicationStatsQuery

export const videoPublicationKeys = {
  all: ['video-publications'] as const,
  lists: ['video-publications', 'list'] as const,
  list: (query: VideoPublicationListQuery) => [...videoPublicationKeys.lists, query] as const,
  stats: (filters: PublicationFilters) => [...videoPublicationKeys.all, 'stats', filters] as const,
  trend: (id: string) => [...videoPublicationKeys.all, 'trend', id] as const,
}

export function useVideoPublications(query: VideoPublicationListQuery) {
  return useQuery({
    queryKey: videoPublicationKeys.list(query),
    queryFn: ({ signal }) =>
      request('/video-publications', {
        query: { ...query },
        schema: PublicationPageSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  })
}

/** 发布对话框中该成片已有的登记记录（一页读完） */
export function useRenderPublications(renderId: string | undefined) {
  const query: VideoPublicationListQuery = { page: 1, pageSize: 20, renderId, sort: 'recent' }
  return useQuery({
    queryKey: videoPublicationKeys.list(query),
    queryFn: ({ signal }) =>
      request('/video-publications', {
        query: { ...query },
        schema: PublicationPageSchema,
        signal,
      }),
    enabled: Boolean(renderId),
  })
}

export function useVideoPublicationStats(filters: PublicationFilters) {
  return useQuery({
    queryKey: videoPublicationKeys.stats(filters),
    queryFn: ({ signal }) =>
      request('/video-publications/stats', {
        query: { ...filters },
        schema: VideoPublicationStatsSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  })
}

export function useVideoPublicationTrend(id: string) {
  return useQuery({
    queryKey: videoPublicationKeys.trend(id),
    queryFn: ({ signal }) =>
      request(`/video-publications/${id}/trend`, { schema: VideoPublicationTrendSchema, signal }),
  })
}

export function useRegisterVideoPublication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: RegisterVideoPublicationRequest) =>
      request('/video-publications', {
        method: 'POST',
        body,
        schema: VideoPublicationSchema,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: videoPublicationKeys.all }),
  })
}

export function useUpdateVideoPublicationMetrics() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateVideoPublicationMetricsRequest }) =>
      request(`/video-publications/${id}/metrics`, {
        method: 'PATCH',
        body,
        schema: VideoPublicationSchema,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: videoPublicationKeys.all }),
  })
}
