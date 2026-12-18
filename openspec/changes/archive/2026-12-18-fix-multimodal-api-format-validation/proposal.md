# Proposal

## Why

新增「多模态」模型类型时，只改了共享 `model-settings.schema.ts` 的服务端/共享校验，但前端表单校验逻辑仍沿用旧的「API 格式的类型必须等于模型类型」判断。结果：为「分镜参考图生成」创建/选择多模态模型并使用 `OpenAI Chat Completions` 格式时，保存前被前端拦截，提示「`OpenAI Chat Completions 格式` 不能用于多模态模型」。

## What Changes

- 前端 [model-settings-form.ts](file:///E:/projects/KnowFrame-main/apps/web/src/features/model-settings/model-settings-form.ts) 的 `apiFormatsOfKind` 改为委托 uses 共享的 `modelApiFormatsOfKind`（多模态 → `OPENAI_CHAT`），使新增多模态模型时 API 格式下拉能出现可选格式。
- 前端 `findFormProblem` 的「格式与类型不匹配」校验改用共享的 `isApiFormatAllowedForKind`，与共享 schema 口径一致，允许多模态模型使用 `OPENAI_CHAT`。

## Capabilities

### Modified Capabilities

- `model-settings`: 新增 Requirement，明确前端表单校验允许多模态模型使用 OpenAI Chat Completions 格式。

## Impact

- 代码：仅前端 `model-settings-form.ts`，无后端、无 shared 契约、无数据库迁移。
- 测试：更新前端 `model-settings-form.test.ts`，覆盖 `apiFormatsOfKind(MULTIMODAL)` 返回 `OPENAI_CHAT`，以及 `findFormProblem` 不再拒绝多模态 + `OPENAI_CHAT`。
- 规格：修改 `model-settings`（新增 1 条 Requirement）。