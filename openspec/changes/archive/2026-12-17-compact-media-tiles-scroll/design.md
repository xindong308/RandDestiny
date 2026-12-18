# Design

## Context

`.product-view-grid`（角色设定图）与 `.reference-image-grid`（参考图与首帧）当前都是 `display: grid; gap: var(--kf-gap-sm); grid-template-columns: repeat(auto-fill, minmax(260px, 1fr))`。格子较宽，图片一多就不断换行向下堆叠，页面被拉长。需求是：格子尺寸适中（更小），图片多时容器内横向滚动。

## Goals / Non-Goals

**Goals:**

- 把两个素材网格格子最小宽从 260px 调到适中（200px），保持正方形、圆角、间距不变。
- 图片数量超出容器宽度时，容器内出现横向滚动、左右滑动查看，不继续向下无限堆叠。

**Non-Goals:**

- 不改两块面板内部的图片格结构、上传/删除/生成/确认交互。
- 不改生成视频页素材区纵向堆叠的既有规则。

## Decisions

### 1. 固定列宽 + 横向滚动，取代 auto-fill 纵向堆叠

将 `.product-view-grid`、`.reference-image-grid` 的 `grid-template-columns` 从 `repeat(auto-fill, minmax(260px, 1fr))` 改为固定单行流式排布：`grid-auto-flow: column; grid-auto-columns: 200px; grid-template-rows: 1fr;` 并给容器加 `overflow-x: auto`、`padding-bottom: 4px`，保留 `gap: var(--kf-gap-sm)`。

- 理由：固定列宽 + `overflow-x: auto` 直接满足「尺寸适中 + 图片多时横向滚动」，一行排列、左右滑动查看。
- 备选：保留 `auto-fill minmax(200px,1fr)` 并多行堆叠 —— 仍会向下拉长；继续用 `flex` + `overflow-x:auto` 也可，但 grid 与现有结构更接近。

### 2. 格子尺寸取 200px

图片格 `aspect-ratio: 1/1` 保持，最小列宽设为 `200px`（`grid-auto-columns: 200px`），比 260px 更紧凑，仍满足参考图可读。

- 理由：200px 在「不过度缩小影响预览」与「一行放更多」之间取平衡。
- 备选：180px 更紧凑但预览更小；220px 变化不大。

### 3. 两个网格共用规则

继续让 `.product-view-grid` 与 `.reference-image-grid` 共用同一套选择器与规则，图片格与上传占位格尺寸一致。

- 理由：与上一版「素材图片网格一致」的意图一致，避免再次漂移。

## Risks / Trade-offs

- [固定单行 + 横向滚动后，图片少时下面空出整行] → 一行内更紧凑、图片少时占位格与图片格仍同尺寸，横向滚动仅在超出时出现，观感可接受。
- [横向滚动在少量图片时产生无意义的横向滚动条] → 仅当内容超宽时 `overflow-x: auto` 才出现滚动条，少量图片时无影响。

## Migration Plan

- 纯前端 CSS 改动，无数据库迁移、无接口变化，刷新即生效。
- 回滚：恢复 `repeat(auto-fill, minmax(260px, 1fr))` 并去掉 `overflow-x`，改动集中在一处 CSS。

## Open Questions

无。