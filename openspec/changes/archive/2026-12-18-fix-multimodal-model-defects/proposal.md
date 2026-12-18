# Proposal

## Why

「多模态模型改为图像生成格式（`dashscope-image`）」上线后遗留了几处一致性与兼容缺陷：旧版保存的「多模态 + OpenAI Chat Completions」条目在加载时会让整份模型设置校验失败并回退为空配置；分镜参考图环节的错误提示、前端模型能力配置界面与 `video-studio/meta` 运行摘要仍按旧语义或遗漏处理，与「分镜参考图走图像模型」的新定位不一致。

## What Changes

- 后端加载模型设置时，把旧「多模态」条目在内存中迁移为图像生成格式：`apiFormat` 归一化为 `dashscope-image`，并补齐 `supportsReferenceImages` / `supportsEdit` / `editModel` 的默认值，SHALL NOT 因旧条目导致整份设置回退空配置（不涉及数据库结构迁移）。
- 修正分镜参考图环节未配置时的提示文案为「图像模型」，SHALL NOT 再显示「多模态模型」。
- 前端「自定义模型」弹窗的高级配置对「多模态」类型 SHALL 同样显示参考图 / 编辑能力字段，与图像模型一致。
- `video-studio/meta` 的模型摘要 SHALL 补充分镜参考图环节的默认模型与 `configured` 状态。
- 修正 model-settings 相关代码中「多模态沿用 OpenAI Chat Completions」的过时注释。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `model-settings`: 新增「旧多模态条目加载时迁移」「运行摘要包含分镜参考图环节」需求；修改「多模态模型使用图像生成格式」「分镜参考图生成环节使用图像模型」需求。

## Impact

- 代码：`apps/server/src/modules/video/settings/model-settings.repository.ts`（旧多模态迁移）、`model-runtime-config.service.ts`（错误文案 + 运行摘要）、`apps/web/src/features/model-settings/components/AddModelModal.tsx`（多模态能力字段）、`apps/web/src/features/model-settings/model-settings-form.ts`（注释）、`packages/shared/src/constants/model-settings.constants.ts`（注释）。
- 契约：`packages/shared/src/schemas/video-studio.schema.ts` 的 `VideoStudioModelSummarySchema` 与 `configured` 增加 `shot-reference-image` 字段（叠加字段，非破坏性）。
- 数据库：无结构迁移，无需生成迁移文件。
- 测试：更新 / 新增 server 仓储迁移、运行摘要，以及前端模型表单相关测试。