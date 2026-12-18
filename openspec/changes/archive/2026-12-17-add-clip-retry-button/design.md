# Design

## Context

见 proposal.md。现状要点：

- 镜头素材进度表由 `ClipProgressTable.tsx` 渲染（[clip-progress-table.tsx](file:///E:/projects/KnowFrame-main/apps/web/src/features/video-studio/components/ClipProgressTable.tsx)），有「重新生成」复选框列，勾选后由 `GenerationEditor.handleRender()` 统一提交 `clip-runs`，`regenerateClipIds` 即勾选的 clip id。
- 已有纯函数 [canRegenerateClip](file:///E:/projects/KnowFrame-main/apps/web/src/features/video-studio/video-clips.ts#L130-L132)：`succeeded` / `failed` 可重新生成。
- 复用路径：`GenerationEditor` 持有 `render`（`useGenerateClips`）与 `clipSpec` / `clipModes` / `audio` 状态，`settings = buildClipRenderFields(...)` 生成 `regenerateClipIds + 画质/模型/生成方式/声音` 字段。

## Goals / Non-Goals

**Goals:**

- 失败分镜在素材列表独立一列一键单独重新生成，不改变其它分镜。

**Non-Goals:**

- 不改后端接口与 `packages/shared`，不新增独立重试接口。
- 不改「确认未生成」的人工处置、不改整批勾选重做的现有能力。

## Decisions

### 1. 「重新生成」按钮单独成列，只对失败分镜展示

- 在 `ClipProgressTable` 新增独立「重新生成」列，仅 `clip.status === VideoClipStatus.FAILED` 时渲染「重新生成」按钮；原「重新生成」复选框列改名为「再次计费」列（其内容本就是「再次计费」复选框），避免与按钮列重名。
- `Table` 的 `scroll.x` 由 640 调大（约 760）以容纳新增列，并保持横向可滚动查看。
- 理由：一键重新生成与批量勾选语义不同，分开成列更清晰；单点按钮聚焦失败态。

### 2. 重新生成复用「提交 clip-runs + regenerateClipIds=[id]」路径

- `ClipProgressTable` 新增 `onRetry(clip)` prop → `ClipGenerationOptions` 透传 → `GenerationEditor` 新增 `retryClip(id)`。
- `retryClip(id)` 把 `regenerateClipIds` 置为 `[id]` 后走与 `handleRender` 相同的提交与付费确认弹窗，而不是新起一套请求。
- 理由：后端已支持按 `regenerateClipIds` 只重做指定素材；复用它保证与整批重做语义一致、无新契约。

### 3. 复用「再次计费」的禁用条件

- 「重新生成」按钮的禁用条件与复选框 `selectionDisabled` 一致（表单禁用或视频生成服务未配置即禁用），并沿用提交中的加载态。
- 理由：避免在不可提交状态下误触重新生成。

## Risks / Trade-offs

- [误触产生付费] → 保留现有付费确认弹窗（`handleRender` 的 `modal.confirm`），重新生成只是把重做范围缩小到单个素材。
- [用户改了脚本/分镜后再重新生成旧失败素材] → 仍走 `regenerateClipIds` 指定镜头，服务端按当前提交内容与请求快照幂等判断，与整批重做一致。

## Migration Plan

- 纯前端改动，无 `packages/shared` 变更、无数据库迁移、无新增依赖；刷新即生效。
- 回滚：移除 `onRetry` 透传与独立「重新生成」列即可。

## Open Questions

无。