# Proposal

## Why

模型设置目前只有「文本 / 图像 / 视频」三类类型，无法表达「多模态」模型（同时吃文字 + 图片，产出参考图/画面）。后续要做的「分镜参考图生成」正是这种多模态能力；现在是先把类型与「分镜参考图生成」环节在模型设置里立起来，供用户选择多模态模型，生成管线本身本期不实现。同时在用户侧，当前默认 `STORAGE_PROVIDER=mock`（内存存储）导致每次改代码/重启都要重新生成或上传设定图与分镜，需要给出持久化存储的落点与约定。

## What Changes

- 模型类型增加「多模态」第 4 类（`ModelKind.MULTIMODAL`），其 API 格式沿用 OpenAI Chat Completions（DashScope compatible-mode `/chat/completions`，参考模型 `qwen4-max`）。
- 新增「分镜参考图生成」可单独指定默认模型的环节（`ModelSettingCapability`），期望模型类型为「多模态」。
- **分镜参考图生成管线本期不实现**（无队列任务、无生成适配器、无实体），仅建立模型设置条目与存储 key 约定。
- 存储落点：明确/切换到持久化存储（`STORAGE_PROVIDER=local`），并约定「分镜参考图」的 object key（`video-studio/shots/<generationId>/<shotIndex>/reference.<ext>`）。

## Capabilities

### New Capabilities

（无。）

### Modified Capabilities

- `model-settings`: 新增「模型类型支持多模态」与「分镜参考图生成环节」两条 Requirement。

## Impact

- 代码：
  - `packages/shared` 的 `ModelKind`（新增 `multimodal`）、`ModelSettingCapability`（新增 `shot-reference-image`）、`MODEL_KIND_LABELS`、各环节展示文案、`EXPECTED_KIND`、`ModelKind` 相关的 schema 与测试。
  - `apps/web` 模型设置表单（类型下拉、环节默认模型下拉）自动跟随 shared 枚举展示新条目。
  - 存储持久化：更新 `.env.example` 与 README，说明 `STORAGE_PROVIDER=local` + `STORAGE_LOCAL_DIR`；不改变 `env.config.ts` 的默认值（测试依赖 mock）。
- 契约：涉及 `packages/shared` 枚举与常量变更；无数据库迁移（分镜参考图实体与表结构随生成管线延后）。
- 测试：更新 shared 的 model-settings schema 测试覆盖 `multimodal` 类型与 `shot-reference-image` 环节。
- 规格：修改 `model-settings`，新增 2 条 Requirement。