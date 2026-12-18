# Design

## Context

`VideoProductionPage.tsx` 用 `<div className="video-sheet-grid">` 包裹 `ProductViewsPanel`（1. 角色设定图）与 `ReferenceImagesPanel`（2. 参考图与首帧）。`.video-sheet-grid` 当前与 `.video-brief-grid`、`.video-script-grid`、`.video-edit-grid`、`.video-mix-controls` 共用一条双列 `repeat(2, minmax(0, 1fr))` 规则。该 class 仅被生成视频页这一处使用，改动落点单一，且不牵动其它双列表单/编辑网格。

## Goals / Non-Goals

**Goals:**

- 让生成视频页两块素材面板纵向堆叠、各自占满整行。
- 只拆出 `.video-sheet-grid` 为单列，不改变其它网格。

**Non-Goals:**

- 不改「角色设定图」「参考图与首帧」两块面板内部的内容、交互与既有网格（`product-view-grid` / `reference-image-grid` 保持上一版的自适应规则）。
- 不改生成视频页下方 `ProductionVideoPanel` 及其它页面的布局。

## Decisions

### 1. 把 `.video-sheet-grid` 从共用双列规则中拆出，单独定义为单列

将 `.video-sheet-grid` 移出 `repeat(2, minmax(0, 1fr))` 的共用选择器，单独定义为 `display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr)`，并保留其 `> * { min-width: 0 }` 约束；同时移除 1199px 断点处对它改单列的媒体查询（已无必要）。

- 理由：`.video-sheet-grid` 只用于生成视频页，拆出为单列即可满足需求，且不动 `video-brief-grid` / `video-script-grid` / `video-edit-grid` 等仍在别处使用的双列网格。
- 备选：直接改用 `.page-stack` 并删掉 `.video-sheet-grid` —— 但 `VideoProductionPage` 已用 `Flex vertical gap={16}` 包外层，`.page-stack` 语义与 `video-sheet-grid` 的 `align-items: start` 略有差异，保留专用 class 更直观。

### 2. 保持 `VideoProductionPage.tsx` 结构不变

不改 `VideoProductionPage.tsx`，只让 `.video-sheet-grid` 的列数变化生效，避免多余改动。

- 理由：该页的 `#production-assets` 锚点与子面板顺序无需调整，单列后自然按 DOM 顺序纵向堆叠（角色设定图在上、参考图与首帧在下）。
- 备选：额外显式包裹两个面板 —— 冗余。

## Risks / Trade-offs

- [单列后页面变长] → 可接受：素材区本就是上下流动式阅读，纵向堆叠更贴合「先角色、后参考图」的准备顺序，且宽屏下不会出现左右错位。
- [`video-sheet-grid` 被别处复用却被误改] → 已确认仅 `VideoProductionPage.tsx` 一处使用该 class，改动无扩散。

## Migration Plan

- 纯前端呈现改动：无数据库迁移、无接口变化、`packages/shared` 不变，刷新即生效。
- 回滚：把 `.video-sheet-grid` 加回双列共用选择器并恢复 1199px 媒体查询，改动集中在 CSS 一处。

## Open Questions

无。