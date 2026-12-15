/**
 * @file 模型设置常量
 * @description 定义可配置环节与引擎的展示文案、默认配置、长度上限与连通性测试超时；数据库没有配置时以这些默认值兜底。
 */
import { AgentEngineId, ModelSettingCapability } from '../enums/model-settings.enum'
import { BUILTIN_VIDEO_CLIP_MODELS } from './video-clip.constants'

/** 设置行的固定主键：全局只有一份模型设置 */
export const MODEL_SETTINGS_ID = 'model-settings'

/** 各环节的展示文案与用途说明 */
export const MODEL_SETTING_CAPABILITIES: readonly {
  id: ModelSettingCapability
  label: string
  hint: string
}[] = [
  {
    id: ModelSettingCapability.VIDEO_SCRIPT,
    label: '脚本生成',
    hint: '按创作想法或自备剧本写分镜与提示词',
  },
  {
    id: ModelSettingCapability.VIDEO_ANALYSIS,
    label: '视频分析',
    hint: '拆解参考视频的剧本结构、运镜与节奏',
  },
  {
    id: ModelSettingCapability.PRODUCT_VIEWS,
    label: '角色设定图',
    hint: '按角色人设画正、侧、背三视图，需要本地生图能力',
  },
]

/** 可选的本机执行引擎 */
export const AGENT_ENGINE_OPTIONS: readonly { id: AgentEngineId; label: string; hint: string }[] = [
  { id: AgentEngineId.AGY, label: 'agy（Antigravity）', hint: '默认引擎，适合长文本与分镜改写' },
  { id: AgentEngineId.CODEX, label: 'codex', hint: '适合结构化输出与代码式校验' },
]

/** 全局默认引擎 */
export const DEFAULT_AGENT_ENGINE = AgentEngineId.AGY

/** 自定义大模型的地址与模型名长度上限 */
export const CUSTOM_MODEL_BASE_URL_MAX = 500
export const CUSTOM_MODEL_NAME_MAX = 120
export const CUSTOM_MODEL_API_KEY_MAX = 400
/** 密钥掩码保留的末位数量 */
export const CUSTOM_MODEL_API_KEY_TAIL = 4

/** 连通性测试的超时时间 */
export const MODEL_CONNECTION_TEST_TIMEOUT_MS = 8_000

/** 未做任何配置时的默认值；三个环节默认跟随全局引擎，脚本与分析都不走自定义模型，镜头模型为内置清单 */
export const DEFAULT_MODEL_SETTINGS = {
  defaultEngine: DEFAULT_AGENT_ENGINE,
  engines: {
    [ModelSettingCapability.VIDEO_SCRIPT]: null,
    [ModelSettingCapability.VIDEO_ANALYSIS]: null,
    [ModelSettingCapability.PRODUCT_VIEWS]: null,
  },
  customModels: {
    [ModelSettingCapability.VIDEO_SCRIPT]: null,
    [ModelSettingCapability.VIDEO_ANALYSIS]: null,
  },
  clipModels: BUILTIN_VIDEO_CLIP_MODELS.map(model => ({
    id: model.id,
    label: model.label,
    resolutions: [...model.resolutions],
  })),
}
