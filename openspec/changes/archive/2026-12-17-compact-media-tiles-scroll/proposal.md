# Proposal

## Why

生成视频页里「角色设定图」与「参考图与首帧」的图片格当前用 260px 自适应网格，格子偏大；角色多或参考图多时整片向下堆叠，页面被拉得很长，核对素材时需要反复上下滚动。把格子尺寸调适中、并在图片数量多时改为容器内横向滚动，能在一行里看到更多素材、核对更快。

## What Changes

- 把「角色设定图」与「参考图与首帧」的图片格最小尺寸从 260px 调小到适中（如 180px），仍保持正方形比例与圆角。
- 图片数量超出容器宽度时，容器内出现横向滚动条（左右滑动查看），不再无限制向下堆叠。
- 只调整 `.product-view-grid` 与 `.reference-image-grid` 两处素材网格的排布规则，不改面板内部交互与上传/删除/生成逻辑。

## Capabilities

### New Capabilities

（无。）

### Modified Capabilities

- `web-layout`: 修改 Requirement「素材图片网格一致」，把格子尺寸由固定较大调整为适中，并补充「图片多时横向滚动」的可见行为。

## Impact

- 代码：`apps/web/src/features/video-studio/video-workflow.css`（`.product-view-grid`、`.reference-image-grid` 的格子尺寸与横向滚动规则）。
- 契约：不涉及 `packages/shared`，无数据库迁移，无后端接口变化，不新增依赖。
- 测试：现有前端单测保持通过；通过多图数据的生成视频页做横向滚动与格子尺寸核对。