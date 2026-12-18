# Proposal

## Why

把「生成前审核」改为可选后（`make-production-review-optional`），镜头素材列表的「再次计费」复选框与「重新生成」按钮仍用「当前内容是否对应当前审核」（`matchesReviewedDraft`）作为禁用条件（[ClipGenerationOptions.tsx](file:///E:/projects/KnowFrame-main/apps/web/src/features/video-studio/components/ClipGenerationOptions.tsx#L125) 的 `selectionDisabled = disabled || !reviewed`）。结果：用户**不审核、直接生成**分镜（现在已允许）后，`reviewed=false`，失败分镜的「重新生成」按钮和「再次计费」复选框被禁用，违背 `video-clips` 规格「失败分镜可单独重新生成」。这是上一改动引入的回归。

## What Changes

- 把镜头进度表里「再次计费」复选框与「重新生成」按钮的禁用条件，从「是否对应当前审核」改为「当前内容能否生成」——与页面主「生成」按钮的可用条件一致（设定图已确认 + 草稿合法 + 视频生成服务可用），不再依赖生成前审核。
- 生成前审核继续只是可选项：未审核可生成、可重新生成；审核状态仅用于提示与定向优化。

## Capabilities

### Modified Capabilities

- `video-clips`: 新增 Requirement，明确「再次计费」与「重新生成」入口的可用性只取决于能否生成，与生成前审核无关。

## Impact

- 代码：仅前端两个文件（`GenerationEditor.tsx` 传参、`ClipGenerationOptions.tsx` 禁用条件），无后端、无 shared 契约、无数据库迁移。
- 测试：该判定为组件内联动，现有 Vitest 覆盖纯函数不覆盖组件渲染；以 `pnpm typecheck` + 现有 `video-clips` 规格测试验证，不新增组件端渲染测试。
- 规格：修改 `video-clips` 规格（新增 1 条 Requirement）。