# Proposal

## Why

生成视频页与「补充素材」弹窗里的「参考图与首帧」面板仍用 Ant Design 栅格（xs / sm / lg / xl / xxl）排布首帧图与参考图：参考图列数在不同宽度之间反复跳变，首帧图独占一个过宽的列却只放一张小图、留下大片空白，图片格与上传占位格尺寸不一致。这与其他素材面板（角色设定图的自适应网格）以及全站已收敛的断点与间距档位不一致，观感不协调。

## What Changes

- 把「参考图与首帧」面板从 antd `Row/Col` 栅格改为 CSS grid 自适应网格，与角色设定图的 `.product-view-grid` 网格规则保持一致。
- 首帧图与参考图在同一套网格内对齐：首帧图不再独占一个过宽空列，与参考图格子同尺寸对齐。
- 统一图片格与上传占位格的尺寸（最小格宽、1:1 比例、圆角）与间距（使用 `--kf-gap-*` 档位）。
- 断点只保留全站统一的三档（1280 / 1080 / 768），取消 lg / xl / xxl 混用带来的列数反复切换。

## Capabilities

### New Capabilities

（无。本次只调整界面呈现，不新增能力。）

### Modified Capabilities

- `web-layout`: 新增一条 Requirement「素材图片网格一致」，约束参考图、首帧图与角色设定图等素材网格使用同一套网格规则、格子尺寸与间距档位。

## Impact

- 代码：`apps/web/src/features/video-studio/components/ReferenceImagesPanel.tsx`、`apps/web/src/features/video-studio/components/ReferenceImageTile.tsx`，以及 `apps/web/src/features/video-studio/video-workflow.css`（新增统一网格 class）。
- 契约：不涉及 `packages/shared`，无数据库迁移，无后端接口变化，不新增依赖。
- 测试：现有 `reference-images` 相关单测保持通过；网格行为通过 1440 / 1280 / 1024 三档宽度截图核对。