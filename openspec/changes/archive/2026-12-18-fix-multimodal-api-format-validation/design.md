# Design

## Context

共享层已支持「多模态 → `OPENAI_CHAT`」：`model-settings.constants.ts` 的 `modelApiFormatsOfKind` 对 `MULTIMODAL` 特判返回 `OPENAI_CHAT`，`isApiFormatAllowedForKind` 据此判断；`model-settings.schema.ts` 的服务端校验也已改用 `isApiFormatAllowedForKind`。

但前端 `model-settings-form.ts` 有自己的两份重复逻辑，未同步：

- `apiFormatsOfKind`（第 64-66 行）：`MODEL_API_FORMATS.filter(item => item.kind === kind)` —— 对 `MULTIMODAL` 返回空数组，新增多模态模型时格式下拉无选项。
- `findFormProblem`（第 251-252 行）：`if (format.kind !== model.kind)` —— 对多模态 + `OPENAI_CHAT`（`format.kind === LLM`）判定为不匹配，报「不能用于多模态模型」。

## Goals / Non-Goals

- Goal：让前端表单校验与共享口径一致，多模态模型可用 `OPENAI_CHAT` 并可通过校验。
- Non-Goal：不改共享 schema / 后端；不改多模态的 API 格式映射结论（仍只为 `OPENAI_CHAT`）。

## Decisions

### 1. 复用共享函数，消除前端重复

- `apiFormatsOfKind(kind)` 改为直接 `return modelApiFormatsOfKind(kind)`。
- `findFormProblem` 的格式判断改为 `if (!isApiFormatAllowedForKind(model.apiFormat, model.kind))`。
- 两项都从 `@knowframe/shared` 引入，保证与共享 `model-settings.schema.ts` 完全一致。

## Risks / Trade-offs

- 无后端契约/数据变化；仅前端校验与下拉恢复，风险低。

## Migration Plan

无。