# Tasks

## 1. 前端：失败分镜增加独立「重新生成」列

- [x] 1.1 在 `ClipProgressTable.tsx` 新增 `onRetry` prop，并把「重新生成」按钮放到独立一列（仅 `status === VideoClipStatus.FAILED` 渲染，按钮文案为「重新生成」）；原「重新生成」复选框列改名为「再次计费」列以避免重名，`Table` 的 `scroll.x` 调大以支持横向滚动查看。验证：`pnpm --filter @knowframe/web typecheck` 通过。
- [x] 1.2 在 `ClipGenerationOptions.tsx` 透传 `onRetry`，并在 `GenerationEditor.tsx` 新增 `retryClip(id)`：将 `regenerateClipIds` 置为 `[id]` 后复用现有 `handleRender` 的提交与付费确认。验证：`pnpm --filter @knowframe/web typecheck` 通过，点击失败分镜「重新生成」仅重新提交该分镜。

## 2. 测试与说明

- [x] 2.1 更新 `video-clips.test.ts`（或相关组件测试），覆盖「失败分镜可单独重新生成、其它状态不显示按钮」；如新增纯函数（如 `canRetryClip`）一并单测。验证：`pnpm --filter @knowframe/web test` 通过。
- [x] 2.2 更新 `ClipProgressTable.tsx` 与 `GenerationEditor.tsx` 文件头注释，说明失败分镜单独重新生成的职责边界。验证：`pnpm lint` 通过。

## 3. 全量校验

- [x] 3.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。

## Workflow follow-up

- 归档前确认 `openspec validate --specs` 全部通过。
- 归档时把规格变更同步到 README.md 与 apps/server/src/modules/video/README.md。