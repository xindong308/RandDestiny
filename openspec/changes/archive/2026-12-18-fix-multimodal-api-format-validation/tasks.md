# Tasks

## 1. 前端：表单校验与格式下拉对齐共享口径

- [x] 1.1 在 `model-settings-form.ts` 引入 `modelApiFormatsOfKind` 与 `isApiFormatAllowedForKind`，把 `apiFormatsOfKind` 改为 `return modelApiFormatsOfKind(kind)`。验证：`pnpm --filter @knowframe/web typecheck` 通过。
- [x] 1.2 在 `model-settings-form.ts` 的 `findFormProblem` 把 `format.kind !== model.kind` 改为 `!isApiFormatAllowedForKind(model.apiFormat, model.kind)`。验证：`pnpm --filter @knowframe/web typecheck` 通过。
- [x] 1.3 更新 `model-settings-form.test.ts`：`apiFormatsOfKind(ModelKind.MULTIMODAL)` 返回 `OPENAI_CHAT`；`findFormProblem` 不再拒绝多模态 + `OPENAI_CHAT`。验证：`pnpm --filter @knowframe/web test` 通过。

## 2. 全量校验

- [x] 2.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。