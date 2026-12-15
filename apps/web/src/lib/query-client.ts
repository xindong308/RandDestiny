/**
 * @file Query 客户端
 * @description 全局 TanStack Query 配置：业务错误（4xx）不重试，网络与服务端错误最多重试 2 次。
 */
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from './request'

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: error => {
      // 业务错误已由各请求 hook 统一提示，这里只负责重试策略
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) return
    },
  }),
  mutationCache: new MutationCache(),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
        return failureCount < 2
      },
    },
  },
})
