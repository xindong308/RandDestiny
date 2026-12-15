# Proposal

## Why

当前「用哪个模型」这件事分散在两处、且都很别扭：镜头生成模型与画质在渲染面板里可选，但脚本生成、视频分析、角色设定图分别用哪套 AI 引擎只能改 `.env` 里的 `MASTRA_VIDEO_SCRIPT_ENGINE` 等变量并重启后端；想换成自己的大模型则完全没有入口。结果是每换一次模型都要停服务、改文件、重启，试错成本高，也没法在同一台机器上针对不同环节使用不同能力的模型。

## What Changes

- 新增「模型设置」页：集中查看与修改三类模型配置，保存后**下一次任务即时生效**，不需要重启后端。
  - **各环节 AI 引擎**：脚本生成、视频分析、角色设定图分别选择 `agy`、`codex` 或「跟随全局默认」，并展示当前实际生效值与来源。
  - **自定义大模型 API**：填写 base URL、API key、模型名，让脚本生成与分析走 OpenAI 兼容接口，不再依赖本地 CLI。
  - **镜头生成模型目录**：在内置 `happywan`、`happywan-prime` 之外可新增自定义模型条目（模型标识、展示名、支持的画质），供渲染时选择。
- 配置持久化到数据库（新增 `app_settings` 表 + 迁移），启动时若数据库没有配置则从 `.env` 播种，未配置项继续回退 `.env` 与内置默认值。
- 新增连通性测试：配置页可以「测试连接」，用当前表单值真实探测一次（Mastra health、自定义模型的模型列表或最小请求、ComfyUI 队列接口），失败时返回可读错误。
- **BREAKING**（契约层）：`VideoClipModel` 从固定枚举改为「内置取值 + 自定义标识」，`RenderVideoRequestSchema.clipModel` 的校验从 `z.enum` 改为「字符标识 + 与设置中的目录匹配」；`GET /api/v1/video-studio/meta` 增加生效来源字段。
- 接入层适配器不再只在模块初始化时按环境变量装配一次，改为在每次调用时从配置服务读取，使界面修改即时生效。

## Capabilities

### New Capabilities

- `model-settings`: 模型设置的读取、修改、校验、连通性测试与生效语义——覆盖各环节 AI 引擎选择、自定义大模型 API 接入、镜头生成模型目录维护，以及「数据库配置 → 环境变量 → 内置默认」的回退链与配置来源展示。

### Modified Capabilities

- `platform-integrations`: 适配器的选择与参数解析从「启动时按环境变量一次性装配」改为「运行时按配置服务解析，配置缺失时回退环境变量」；新增「自定义大模型」能力的端口与适配器约束。
- `video-clips`: 镜头生成模型由固定枚举扩展为可配置目录，`clipModel` 的校验规则与 `meta` 暴露的默认模型来源随之变化。

## Impact

**契约（packages/shared）**
- 新增 `schemas/model-settings.schema.ts`、`constants/model-settings.constants.ts`、相关枚举；新增 `ModelSettingsSchema`、`UpdateModelSettingsRequestSchema`、`ModelConnectionTestRequestSchema`。
- 修改 `enums/video-clip.enum.ts`（`VideoClipModel` 改为内置常量 + 自定义标识校验）、`schemas/video-studio.schema.ts` 的 `clipModel` 校验与 `VideoStudioMetaSchema`。

**后端（apps/server）**
- 新增 `modules/video/settings/`（实体、服务、控制器、映射、连接测试）与 `migrations/<时间戳>-ModelSettings.ts`。
- 修改 `integrations/agent/agent.module.ts`、`integrations/video-gen/*`、`integrations/reviewer/*` 的装配方式；新增 `integrations/agent/adapters/openai-compatible.adapter.ts`。
- 修改 `configs/env.config.ts`（新增自定义模型的必填校验，保留原变量作为回退）、`modules/video/studio/video-generation.service.ts` 的 `meta()`。

**前端（apps/web）**
- 新增 `features/model-settings/`（api、组件、纯函数）与 `/settings/models` 路由页面，加入侧边导航入口。
- 修改 `features/video-studio/video-clips.ts`（模型选项改为从 meta 读取）、`components/ClipGenerationOptions.tsx`。

**数据库**
- 需要迁移：新增 `app_settings` 表（单行 JSONB 配置 + 更新时间），不修改既有表结构。

**文档**
- 同步 `README.md`、`apps/server/src/modules/video/README.md`、`integrations/README.md`、`apps/server/.env.example`。
