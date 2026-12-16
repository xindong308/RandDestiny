# Proposal

## Why

当前模型设置把脚本与视频分析绑定在本机 CLI（`agy`/`codex`）、角色设定图绑定在本机生图、镜头生成绑定在本机 ComfyUI 与两条内置 HappyWan 模型上，并让脚本与分析共用一把 API key。使用者要求所有模型都使用云端服务、没有本地或内置模型、各厂商 API key 相互独立，并且能在界面上配置全部模型。现状既无法真正接入云端厂商，也无法保证不同厂商密钥隔离，未配置时还会用内置条目掩盖问题。

## What Changes

- **BREAKING** 模型设置从「执行引擎 + 共用密钥 + 内置镜头模型」改为「厂商连接 + 独立密钥 + 模型目录 + 各环节默认模型」。
- 新增厂商预设：OpenAI、DeepSeek、阿里云百炼（DashScope）、火山方舟、智谱 BigModel、Moonshot，以及自定义 OpenAI 兼容厂商；每个连接独立保存接口地址与 API key，读取接口只回传是否配置与末四位。
- 模型目录覆盖三类模型：文本大模型（脚本生成、视频分析）、图像模型（角色设定图）、视频模型（镜头生成）。每个模型条目绑定一个厂商连接，并声明自身能力：视频模型声明支持画质、单次最大时长、最大参考图数量、是否支持首帧、是否支持原生声音；图像模型声明是否支持参考图与基于上一版修改。
- 移除全部本机执行路径：删除 `agy`/`codex`/Mastra 引擎、ComfyUI/HappyWan 适配器与内置镜头模型目录，以及 `MASTRA_*`、`COMFYUI_*`、`AGENT_PROVIDER`、`VIDEO_GEN_PROVIDER` 等模型选择环境变量。
- 脚本生成与视频分析统一走云端 OpenAI 兼容对话接口；角色设定图走云端图像模型；镜头生成走阿里云百炼 Wan 视频生成接口（异步任务：创建任务后轮询）。
- 未配置对应模型时不再使用内置默认值静默兜底：允许分步保存配置，但提交依赖该模型的任务时返回可读的业务错误，并提示先到模型设置中配置。
- 现有配置一次性迁移：清除旧共用 API key、引擎选择与两条内置 HappyWan 条目，模型目录置空并引导重新配置；历史生成记录保留提交时的模型标识，不受目录清空影响。
- 连通性测试改为按厂商连接发起，支持测试新填写的密钥或沿用已保存的密钥；密钥仍只保存在后端。
- 前端模型设置页重构为「厂商连接 / 模型目录 / 环节默认模型」三段；生成页的镜头模型选项只来自已配置的视频模型。

## Capabilities

### New Capabilities

（无新增能力；云端模型配置仍归属现有 `model-settings`，外部适配归属 `platform-integrations`。）

### Modified Capabilities

- `model-settings`：删除「数据库 → 环境变量 → 内置默认值」回退链、执行引擎选择、共用密钥与内置镜头模型目录；改为厂商连接、独立密钥、三类模型目录、各环节默认模型、能力校验与配置完整度提示。
- `platform-integrations`：删除本机引擎与 ComfyUI 适配器选择；定义云端文本、图像、视频适配器按每次调用解析厂商连接与密钥；mock 适配器仅用于自动化测试；未配置时返回可读错误而不是回退 mock。
- `video-clips`：镜头模型目录不再包含内置条目；提交时按模型声明的画质、最大时长、参考图数量、首帧与原生声音能力校验；请求快照记录云端厂商、远端模型与接口版本，不再记录 ComfyUI 工作流版本。
- `video-product-views`：角色设定图生成改为调用云端图像模型，不再依赖本机生图引擎；未配置图像模型时生成任务失败并给出可读原因。

## Impact

- **共享契约**：修改 `packages/shared` 中模型设置 schema/枚举/常量、`VideoStudioModelSummary` 与镜头模型条目结构；移除 `AgentEngineId`、`VideoClipModel` 内置模型枚举与 `ModelSettingSource`。
- **数据库**：`app_settings.payload` 结构变更，需要手写 TypeORM 数据迁移，重写 `model-settings` 行并清空旧密钥与引擎配置；表结构不变，不开启 `synchronize`。
- **后端**：`modules/video/settings` 的仓储、运行时解析、服务、控制器与 DTO；`integrations/agent`、`integrations/video-gen`；新增 `integrations/image-gen`；`video/clips`、`video/views`、`video/studio` 的模型解析与校验；`configs/env.config.ts` 删除本地模型变量。
- **前端**：`features/model-settings` 页面、组件与表单纯函数全部重写；`features/video-studio` 的模型摘要、镜头模型选项与相关测试同步调整。
- **文档与配置**：更新根 `README.md`、`apps/server/src/modules/video/README.md`、`apps/server/src/integrations/README.md` 与 `apps/server/.env.example`。
- **兼容性**：这是配置结构的破坏性变更，旧前端或旧配置不能直接复用；历史任务与素材继续可读。
