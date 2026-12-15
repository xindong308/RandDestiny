/**
 * @file 环境变量校验测试
 * @description 验证必填项缺失报错、空字符串视为未配置、OSS 存储约束、ComfyUI 镜头生成的地址与存储约束、脚本自动修订默认值、不支持的适配器名称报错、生产环境或 API/worker 分进程时禁止 mock 存储，以及产品三视图超时与生图引擎的校验。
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
  it('ComfyUI 必须配置合法地址与持久化存储', () => {
    const comfy = {
      ...base,
      VIDEO_GEN_PROVIDER: 'comfyui',
      STORAGE_PROVIDER: 'local',
    }
    expect(() => validateEnv(comfy)).toThrow('COMFYUI_API_URL')
    expect(() => validateEnv({ ...comfy, COMFYUI_API_URL: 'http://user:secret@host' })).toThrow(
      'COMFYUI_API_URL',
    )
    expect(() =>
      validateEnv({ ...comfy, COMFYUI_API_URL: 'http://host', STORAGE_PROVIDER: 'mock' }),
    ).toThrow('STORAGE_PROVIDER')
    expect(validateEnv({ ...comfy, COMFYUI_API_URL: 'http://host' }).COMFYUI_POLL_INTERVAL_MS).toBe(
      5000,
    )
  })
  it('只填必填项时其余使用默认值，空字符串视为未配置', () => {
    const env = validateEnv({ ...base, REDIS_PASSWORD: '' })
    expect(env.REDIS_PASSWORD).toBeUndefined()
    expect(env.VIDEO_SCRIPT_AUTO_REVISE_ENABLED).toBe(false)
    expect(env.VIDEO_DOWNLOAD_PROVIDER).toBe('mock')
    expect(env.REVIEWER_PROVIDER).toBe('mock')
  })

  it('缺少数据库配置时报错', () => {
    expect(() => validateEnv({})).toThrow('DB_USERNAME')
  })

  it('AGENT_PROVIDER=mastra 时必须配置 Mastra 服务地址', () => {
    expect(() => validateEnv({ ...base, AGENT_PROVIDER: 'mastra' })).toThrow('MASTRA_API_URL')
    expect(
      validateEnv({ ...base, AGENT_PROVIDER: 'mastra', MASTRA_API_URL: 'http://localhost:4111' })
        .AGENT_PROVIDER,
    ).toBe('mastra')
  })

  it('不支持的适配器名称报错', () => {
    expect(() => validateEnv({ ...base, AGENT_PROVIDER: 'langchain' })).toThrow('AGENT_PROVIDER')
    expect(() => validateEnv({ ...base, VIDEO_GEN_PROVIDER: 'runway' })).toThrow(
      'VIDEO_GEN_PROVIDER',
    )
    expect(() => validateEnv({ ...base, REVIEWER_PROVIDER: 'gpt' })).toThrow('REVIEWER_PROVIDER')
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

  it('ComfyUI 分辨率仅接受节点支持的值，未配置时交给模型设置的内置默认决定', () => {
    expect(validateEnv(base).COMFYUI_VIDEO_RESOLUTION).toBeUndefined()
    expect(
      validateEnv({ ...base, COMFYUI_VIDEO_RESOLUTION: '480P' }).COMFYUI_VIDEO_RESOLUTION,
    ).toBe('480P')
    expect(
      validateEnv({ ...base, COMFYUI_VIDEO_RESOLUTION: '' }).COMFYUI_VIDEO_RESOLUTION,
    ).toBeUndefined()
    expect(() => validateEnv({ ...base, COMFYUI_VIDEO_RESOLUTION: '4K' })).toThrow(
      'COMFYUI_VIDEO_RESOLUTION',
    )
  })

  it('产品三视图的超时默认 20 分钟，生图引擎可单独配置，留空沿用 MASTRA_ENGINE', () => {
    const env = validateEnv({ ...base, MASTRA_PRODUCT_VIEW_ENGINE: '' })
    expect(env.PRODUCT_VIEW_TIMEOUT_MS).toBe(1_200_000)
    expect(env.MASTRA_PRODUCT_VIEW_ENGINE).toBeUndefined()
    expect(
      validateEnv({
        ...base,
        PRODUCT_VIEW_TIMEOUT_MS: '60000',
        MASTRA_PRODUCT_VIEW_ENGINE: 'codex',
      }),
    ).toMatchObject({ PRODUCT_VIEW_TIMEOUT_MS: 60_000, MASTRA_PRODUCT_VIEW_ENGINE: 'codex' })
    expect(() => validateEnv({ ...base, PRODUCT_VIEW_TIMEOUT_MS: '0' })).toThrow(
      'PRODUCT_VIEW_TIMEOUT_MS',
    )
    expect(() => validateEnv({ ...base, MASTRA_PRODUCT_VIEW_ENGINE: 'gemini' })).toThrow(
      'MASTRA_PRODUCT_VIEW_ENGINE',
    )
  })

  it('脚本与视频分析的执行引擎可单独配置，留空沿用 MASTRA_ENGINE', () => {
    const env = validateEnv({
      ...base,
      MASTRA_VIDEO_SCRIPT_ENGINE: 'codex',
      MASTRA_VIDEO_ANALYSIS_ENGINE: '',
    })
    expect(env.MASTRA_VIDEO_SCRIPT_ENGINE).toBe('codex')
    expect(env.MASTRA_VIDEO_ANALYSIS_ENGINE).toBeUndefined()
    expect(() => validateEnv({ ...base, MASTRA_VIDEO_SCRIPT_ENGINE: 'claude' })).toThrow(
      'MASTRA_VIDEO_SCRIPT_ENGINE',
    )
  })
})
