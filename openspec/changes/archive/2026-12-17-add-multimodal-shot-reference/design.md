# Design

## Context

动机见 proposal.md。现状要点：

- `ModelKind` 现为 `llm / image / video`（[model-settings.enum.ts](file:///E:/projects/KnowFrame-main/packages/shared/src/enums/model-settings.enum.ts#L7-L12)）；`ModelSettingCapability` 现为 `video-script / video-analysis / product-views / clip-generation`。
- `EXPECTED_KIND` 与各环节展示文案在 [model-settings.schema.ts](file:///E:/projects/KnowFrame-main/packages/shared/src/schemas/model-settings.schema.ts#L113-L118) 与 [model-settings.constants.ts](file:///E:/projects/KnowFrame-main/packages/shared/src/constants/model-settings.constants.ts)。
- 存储由 `STORAGE_PROVIDER`（`mock | local | oss`）决定，默认 `mock`；`local` 的根目录为 `STORAGE_LOCAL_DIR`（默认 `storage`）。

## Goals / Non-Goals

**Goals:**

- 模型设置新增「多模态」类型与「分镜参考图生成」环节，并可配置多模态默认模型。
- 明确持久化存储落点与分镜参考图 key 约定，并用 `.env.example`/README 引导用户从 mock 切到 local。

**Non-Goals:**

- 不分镜参考图的生成管线（队列、适配器、实体、DB 表）。
- 不改变 `env.config.ts` 的 `STORAGE_PROVIDER` 默认值（测试依赖 mock）。

## Decisions

### 1. 多模态作为独立 `ModelKind`，API 格式沿用 OpenAI Chat Completions

- 新增 `ModelKind.MULTIMODAL = 'multimodal'`，与 `LLM / IMAGE / VIDEO` 并列；`ModelKind` 的类型判定、标签、schema 校验随之扩展。
- 多模态模型的 API 格式沿用 `OPENAI_CHAT`（OpenAI Chat Completions，DashScope compatible-mode `/chat/completions`，参考模型 `qwen4-max`）；`EXPECTED_KIND[SHOT_REFERENCE_IMAGE]` 指向 `MULTIMODAL`，格式映射到 `OPENAI_CHAT`。
- 理由：`qwen4-max` 走 OpenAI 兼容协议，与现有 `OpenAiCompatibleAgentAdapter` 一致，无需新增协议。

### 2. 新增「分镜参考图生成」环节

- 新增 `ModelSettingCapability.SHOT_REFERENCE_IMAGE = 'shot-reference-image'`，展示文案「分镜参考图生成」，`kind = MULTIMODAL`。
- 前后端模型设置表单按 shared 枚举自动呈现新条目，无需额外硬编码。

### 3. 分镜参考图存储 key 约定（本期只约定，不落地）

- 约定 `video-studio/shots/<generationId>/<shotIndex>/reference.<ext>`；实体与表结构随生成管线延后。
- 持久化：不写代码改默认，只在 `.env.example`、README 说明把 `STORAGE_PROVIDER` 设为 `local`（或 `oss`）即可让设定图/分镜/成片在重启后保留。

## Risks / Trade-offs

- [多模态与文本 LLM 共用 `OPENAI_CHAT` 协议] → 类型选择时需能区分「多模态」与「文本」，避免用户误把纯文本模型配到分镜参考图生成；由 `kind` 维度区分，格式相同不影响。
- [切到 local/oss 后旧 mock 数据不可见] → 既有的内存数据不会迁移，切换后需重新生成/上传一次；README 明确说明。

## Migration Plan

- `packages/shared` 新增枚举与常量并重新构建；前端自动跟随。
- 无数据库迁移；存储切换是 `.env` 配置，不走迁移。

## Open Questions

无。