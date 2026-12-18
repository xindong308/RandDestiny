# Tasks

## 1. 前端：入口可用性与审核解耦

- [x] 1.1 在 `ClipGenerationOptions.tsx` 把 `reviewed: boolean` prop 改为 `canGenerate: boolean`，并把 `selectionDisabled={disabled || !props.reviewed}` 改为 `selectionDisabled={disabled || !canGenerate}`；更新文件头注释说明入口可用性基于「能否生成」。验证：`pnpm --filter @knowframe/web typecheck` 通过。
- [x] 1.2 在 `GenerationEditor.tsx` 把传给 `ClipGenerationOptions` 的 `reviewed={current}` 改为 `canGenerate={renderable}`（`current` 仍保留用于审核过期提示与 `ScriptReviewPanel`），并更新文件头注释。验证：`pnpm --filter @knowframe/web typecheck` 通过。

## 2. 全量校验

- [x] 2.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。