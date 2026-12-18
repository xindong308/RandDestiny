/**
 * @file 厂商错误可读化测试
 * @description 验证已知错误码映射为可读中文、未知错误码只保留 code 与截断后的 message、非 JSON 响应体回退为 HTTP 状态提示，且任何分支都不透出整段原始 JSON。
 */
import { describeProviderError } from '../provider-error'

describe('describeProviderError', () => {
  it('把欠费错误码映射为可读中文且不保留原始 JSON', () => {
    const raw = JSON.stringify({
      request_id: '27c5aec8-b3d2-9f3e-94aa-fbe7d6d6c63a',
      code: 'Arrearage',
      message: 'Access denied, please make sure your account is in good standing.',
    })
    const result = describeProviderError(400, raw)
    expect(result).toBe('账户欠费，请先充值并确认账户状态后重试')
    expect(result).not.toContain('request_id')
    expect(result).not.toContain('Access denied')
  })

  it('未知错误码时保留 code 与截断后的 message，不透出原始 JSON', () => {
    const raw = JSON.stringify({ code: 'ModelUnavailable', message: 'model busy'.repeat(40) })
    const result = describeProviderError(400, raw)
    expect(result).toContain('ModelUnavailable：')
    expect(result).not.toContain('"code"')
    expect(result.length).toBeLessThanOrEqual(121)
  })

  it('非 JSON 响应体回退为 HTTP 状态提示', () => {
    const result = describeProviderError(503, 'Service Temporarily Unavailable')
    expect(result).toBe('服务返回 HTTP 503')
  })
})