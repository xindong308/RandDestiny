/**
 * @file 分镜参考图接口与 Query hooks
 * @description 封装生成任务下逐镜头分镜参考图（参考图/首帧）的查询（生成中自动轮询）、人工上传、AI 生成与删除请求；变更成功后用返回的最新数组更新缓存。
 */
import {
  type ShotReferenceRole,
  type VideoShotReferenceList,
  VideoShotReferenceListSchema,
} from '@knowframe/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/lib/request'
import { buildShotReferenceUploadForm, shouldPollShotReferences } from '../shot-references'

const POLL_INTERVAL_MS = 3_000

export const shotReferenceKeys = {
  list: (generationId: string) => ['video-shot-references', generationId] as const,
}

const path = (generationId: string): string =>
  `/video-generations/${generationId}/shot-references`

export function useShotReferences(generationId: string | undefined) {
  return useQuery({
    queryKey: shotReferenceKeys.list(generationId ?? ''),
    queryFn: ({ signal }) =>
      request(path(generationId ?? ''), { schema: VideoShotReferenceListSchema, signal }),
    enabled: Boolean(generationId),
    refetchInterval: ({ state }) =>
      shouldPollShotReferences(state.data) ? POLL_INTERVAL_MS : false,
  })
}

function useShotReferenceMutation<V>(
  send: (variables: V) => Promise<VideoShotReferenceList>,
  generationIdOf: (variables: V) => string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: (list, variables) => {
      queryClient.setQueryData(shotReferenceKeys.list(generationIdOf(variables)), list)
    },
  })
}

export function useUploadShotReference() {
  return useShotReferenceMutation(
    ({ generationId, shotIndex, role, file }: {
      generationId: string
      shotIndex: number
      role: ShotReferenceRole
      file: Blob
    }) =>
      request(`${path(generationId)}/${shotIndex}/image`, {
        method: 'POST',
        body: buildShotReferenceUploadForm(file, role),
        schema: VideoShotReferenceListSchema,
      }),
    variables => variables.generationId,
  )
}

export function useGenerateShotReference() {
  return useShotReferenceMutation(
    ({ generationId, shotIndex, role }: {
      generationId: string
      shotIndex: number
      role: ShotReferenceRole
    }) =>
      request(`${path(generationId)}/${shotIndex}/generate`, {
        method: 'POST',
        body: { role },
        schema: VideoShotReferenceListSchema,
      }),
    variables => variables.generationId,
  )
}

export function useDeleteShotReference() {
  return useShotReferenceMutation(
    ({ generationId, referenceId }: { generationId: string; referenceId: string }) =>
      request(`${path(generationId)}/${referenceId}`, {
        method: 'DELETE',
        schema: VideoShotReferenceListSchema,
      }),
    variables => variables.generationId,
  )
}