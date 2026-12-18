# Proposal

## Why

逐镜头（`per_shot`）生成时，任一镜头失败不会影响其余镜头的结果保留，但当前「镜头素材进度表」只能通过勾选「再次计费」复选框、再回到页面下方点主「生成镜头」按钮来重做，没有针对单个失败分镜的一键重试入口。分镜失败后用户要手动勾选再提交，操作绕且容易误把其它分镜一起选中。

## What Changes

- 在「镜头素材进度表」中，为状态为「生成失败」的分镜在独立一列增加「重新生成」按钮（列表可横向滚动查看）。
- 点击该按钮 SHALL 单独重新提交该分镜（沿用当前画质、模型、生成方式与声音设置），其余分镜不受影响。
- 触发前仍保留付费重做确认，避免误触计费。

## Capabilities

### New Capabilities

（无。）

### Modified Capabilities

- `video-clips`: 新增「失败分镜可单独重新生成」这条 Requirement，约束失败分镜的独立「重新生成」按钮入口与提交语义。

## Impact

- 代码：
  - `apps/web/src/features/video-studio/components/ClipProgressTable.tsx`（失败分镜增加独立「重新生成」列）。
  - `apps/web/src/features/video-studio/components/ClipGenerationOptions.tsx` 与 `GenerationEditor.tsx`（透传 `onRetry`，复用既有 `regenerateClipIds` + `clip-runs` 提交）。
- 契约：不涉及 `packages/shared` 变更，无需数据库迁移；复用现有 `POST /video-generations/:id/clip-runs` 与 `regenerateClipIds` 字段，无新接口、无新增依赖。
- 测试：补充前端 `video-clips.test.ts` / 组件相关单测，覆盖「失败分镜可重试、其余状态不可重试」。
- 规格：修改 `video-clips`，新增 1 条 Requirement。