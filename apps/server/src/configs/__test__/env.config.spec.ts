/**
 * @file 环境变量校验测试
 * @description 验证必填项缺失报错、空字符串视为未配置、OSS 存储约束、生产环境或 API/worker 分进程时禁止 mock 存储，以及云端视频生成的超时与大小限制默认值。
 */
import { validateEnv } from '../env.config'

const base = { DB_USERNAME: 'u', DB_PASSWORD: 'p', DB_DATABASE: 'd' }

describe('validateEnv', () => {
  it('OSS 需要独立凭据，私有存储前缀与 HTTPS 区域端点经过校验', () => {
    expect(() => validateEnv({ ...base, STORAGE_PROVIDER: 'oss' })).toThrow('OSS_ACCESS_KEY_ID')
    const oss = {
      ...base,
      STORAGE_PROVIDER: 'oss',
      OSS_REGION: 'oss-cn-hangzhou',
      OSS_BUCKET: 'knowframe-test',
      OSS_ACCESS_KEY_ID: 'id',
      OSS_ACCESS_KEY_SECRET: 'secret',
    }
    expect(validateEnv(oss)).toMatchObject({
      STORAGE_PROVIDER: 'oss',
      OSS_PREFIX: 'knowframe',
      OSS_LOCAL_FALLBACK_ENABLED: false,
    })
    expect(() =>
      validateEnv({ ...oss, OSS_ENDPOINT: 'http://oss-cn-hangzhou.aliyuncs.com' }),
    ).toThrow('OSS_ENDPOINT')
    expect(() => validateEnv({ ...oss, OSS_PREFIX: '../escape' })).toThrow('OSS_PREFIX')
    expect(() => validateEnv({ ...oss, OSS_SIGNED_URL_TTL_SEC: '7200' })).toThrow(
      'OSS_SIGNED_URL_TTL_SEC',
    )
  })

  it('只填必填项时其余使用默认值，空字符串视为未配置', () => {
    const env = validateEnv({ ...base, REDIS_PASSWORD: '' })
    expect(env.REDIS_PASSWORD).toBeUndefined()
    expect(env.VIDEO_SCRIPT_AUTO_REVISE_ENABLED).toBe(false)
    expect(env.VIDEO_DOWNLOAD_PROVIDER).toBe('mock')
    expect(env.REVIEWER_PROVIDER).toBe('mock')
    expect(env.VIDEO_GEN_POLL_INTERVAL_MS).toBe(5_000)
    expect(env.VIDEO_GEN_MAX_BYTES).toBe(200 * 1024 * 1024)
  })

  it('缺少数据库配置时报错', () => {
    expect(() => validateEnv({})).toThrow('DB_USERNAME')
  })

  it('不支持的适配器名称报错', () => {
    expect(() => validateEnv({ ...base, REVIEWER_PROVIDER: 'gpt' })).toThrow('REVIEWER_PROVIDER')
    expect(() => validateEnv({ ...base, VIDEO_DOWNLOAD_PROVIDER: 'http' })).toThrow(
      'VIDEO_DOWNLOAD_PROVIDER',
    )
  })

  it('生产环境禁止 mock 存储，开发与测试默认仍可使用', () => {
    expect(validateEnv(base)).toMatchObject({ STORAGE_PROVIDER: 'mock', API_RUN_WORKERS: true })
    expect(validateEnv({ ...base, NODE_ENV: 'test' }).STORAGE_PROVIDER).toBe('mock')
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(
      '生产环境不能使用 mock 存储',
    )
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'production', STORAGE_PROVIDER: 'mock' }),
    ).toThrow('STORAGE_PROVIDER')
    expect(
      validateEnv({ ...base, NODE_ENV: 'production', STORAGE_PROVIDER: 'local' }).STORAGE_PROVIDER,
    ).toBe('local')
  })

  it('API 与 worker 分进程（API_RUN_WORKERS=false）时禁止 mock 存储', () => {
    expect(() => validateEnv({ ...base, API_RUN_WORKERS: 'false' })).toThrow(
      'mock 存储无法在进程间共享媒体',
    )
    expect(
      validateEnv({ ...base, API_RUN_WORKERS: 'false', STORAGE_PROVIDER: 'local' }),
    ).toMatchObject({ API_RUN_WORKERS: false, STORAGE_PROVIDER: 'local' })
  })

  it('云端视频生成的超时与大小限制可配置', () => {
    expect(
      validateEnv({
        ...base,
        VIDEO_GEN_REQUEST_TIMEOUT_MS: '60000',
        VIDEO_GEN_GENERATION_TIMEOUT_MS: '600000',
      }),
    ).toMatchObject({
      VIDEO_GEN_REQUEST_TIMEOUT_MS: 60_000,
      VIDEO_GEN_GENERATION_TIMEOUT_MS: 600_000,
    })
    expect(() => validateEnv({ ...base, VIDEO_GEN_POLL_INTERVAL_MS: '0' })).toThrow(
      'VIDEO_GEN_POLL_INTERVAL_MS',
    )
  })

  it('产品三视图超时默认 20 分钟', () => {
    expect(validateEnv(base).PRODUCT_VIEW_TIMEOUT_MS).toBe(1_200_000)
    expect(() => validateEnv({ ...base, PRODUCT_VIEW_TIMEOUT_MS: '0' })).toThrow(
      'PRODUCT_VIEW_TIMEOUT_MS',
    )
  })
})
