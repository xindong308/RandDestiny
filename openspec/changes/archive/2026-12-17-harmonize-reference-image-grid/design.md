# Design

## Context

「参考图与首帧」面板现在用 Ant Design 的 `Row/Col` 栅格：首帧图一个 `Col`（`xl={9}` 等），参考图另一个 `Col`（`xl={15}` 等），参考图内部再用 `Row` + `Col`（`REFERENCE_COL`）逐格排布。格子由 `ReferenceImageTile` 的 `TILE_STYLE` 固定为 `maxWidth: 156`、`aspectRatio: 1/1`。同一页面里，角色设定图已改用 `.product-view-grid`（`repeat(auto-fill, minmax(260px, 1fr))`）自适应。两套网格的断点（antd 栅格 vs 全站三档）与格子尺寸（固定 156 vs 自适应 260）不一致，是视觉不协调的来源。改动始终落在现有关键字 `web-layout` 的「素材图片网格一致」这条新增 Requirement 上。

## Goals / Non-Goals

**Goals:**

- 让参考图、首帧图与角色设定图使用同一套网格规则：自适应最小格宽、正方形、圆角与间距档位。
- 消除首帧图独占过宽空列的问题，让首帧图与参考图格子同尺寸、顶部对齐。
- 让图片格与上传占位格尺寸一致，断点不再随 lg / xl / xxl 反复切换。

**Non-Goals:**

- 不改参考图/首帧图的上传、删除、替换、校验与后端存储逻辑，不改任何接口契约。
- 不重做角色设定图面板（`ProductViewsPanel`）；仅在需要时把公共网格规则下沉为可复用 class，避免行为漂移。
- 不改配色与主题，不新增依赖。

## Decisions

### 1. 用 CSS grid 取代 `Row/Col` 栅格

新增 `.reference-image-grid`，规则对齐 `.product-view-grid` 的 `repeat(auto-fill, minmax(260px, 1fr))`，间距用 `--kf-gap-sm`（12px）。首帧图、参考图与上传占位格都作为这个网格的项，格宽自动填充、顶部对齐。

- 理由：`minmax` + `auto-fill` 天然按容器宽度换列，不需要显式断点，直接消除 lg / xl / xxl 混用；与角色设定图同为自适应，观感一致。
- 备选：继续用 `Row/Col` 但统一断点 —— 首帧图空列与「两套网格」的根因仍在。

### 2. 图片格与占位格统一尺寸

`ReferenceImageTile` 的固定 `maxWidth: 156` 改为 `aspect-ratio: 1/1` 且占满网格单元（`width: 100%`，`object-fit: contain`，保留浅色底），上传占位格（`UploadTile`）用同一尺寸与圆角。

- 理由：格子从「固定 156 + 悬空」变为「占满单元」，与角色设定图格子观感一致，也不再有未知留白。
- 备选：只放大格子尺寸但保留固定值 —— 仍无法在窄容器自动换列，会重现溢出或空白。

### 3. 首帧图作为网格第一项，用徽标区分

首帧图不再是左侧独立宽列，而是网格首项，格内顶部放「首帧」区分标记；其「替换 / 删除」操作与参考图「删除」操作统一放在格子下方同一行高。

- 理由：满足「首帧图与参考图同尺寸、顶部对齐」，同时保留首帧图「再次上传会替换」的语义。
- 备选：首帧图维持独立一列但限制为最小格宽 —— 两套格子仍不共用一条基线，对齐需要额外对齐逻辑。

### 4. 复用而非复制网格规则

把 `auto-fill minmax` 规则抽到一个公共 class（如 `.media-tile-grid`），`product-view-grid` 与 `.reference-image-grid` 复用同一份规则，或至少在注释中互相指向，避免未来再次漂移。

- 理由：同一套规则由单一 class 承载，后续新素材面板自动一致。
- 备选：两处各写一份 —— 容易再次不一致。

## Risks / Trade-offs

- [首帧图并入网格后，「首帧」概念弱化] → 首帧格加徽标，面板标题仍为「参考图与首帧」，说明文案保留「仅在首帧优先时用作开头」。
- [首帧图有「替换」、参考图有「删除」，操作行数量不同导致格高不齐] → 所有格子统一「图片在上、操作行在下」的单行结构，按钮高度一致。
- [格子从固定 156 变为自适应，长图或竖图四周出现留白] → 使用 `object-fit: contain` + 浅色底，与角色设定图行为一致。
- [embedded（补充素材弹窗）与卡片（生成视频页）两处形态不同] → 都复用同一个 `ImageEditor` 与新增 class，仅外层容器不同。

## Migration Plan

- 纯前端呈现改动：无数据库迁移、无接口变化、`packages/shared` 不变，刷新即生效。
- 回滚：恢复 `ReferenceImagesPanel` 的 `Row/Col` 结构与 `ReferenceImageTile` 的固定 `TILE_STYLE`，改动集中在两个组件与一处 CSS，回退成本低。

## Open Questions

无。