# Proposal

## Why

生成视频页目前把「角色设定图」与「参考图与首帧」两张卡用 `.video-sheet-grid` 并排成左右两列。两张卡内容高度差异很大（角色设定图通常有一至多张角色卡，参考图区通常只有一列上传格），并排时左右高度错位、互相挤压，观感不协调。把两者改为纵向自上而下堆叠更符合准备素材的顺序：先确认角色设定图，再补参考图与首帧。

## What Changes

- 把生成视频页的素材区从「角色设定图 | 参考图与首帧」左右并排，改为「角色设定图在上、参考图与首帧在下」的纵向堆叠。
- 只调整 `.video-sheet-grid` 这一处页内栅格为单列，不改变 `.video-brief-grid` / `.video-script-grid` / `.video-edit-grid` 等其它双列网格。
- 保持两块卡内容与交互不变，仅改排布顺序与占满整行。

## Capabilities

### New Capabilities

（无。）

### Modified Capabilities

- `web-layout`: 新增一条 Requirement「生成视频素材区纵向排列」，约束生成视频页的角色设定图与参考图/首帧两块素材面板自上而下堆叠、各自占满内容区宽度。

## Impact

- 代码：`apps/web/src/features/video-studio/video-workflow.css`（把 `.video-sheet-grid` 从双列网格拆出为单列），`apps/web/src/pages/VideoProductionPage.tsx`（保持结构，仅配套校验）。
- 契约：不涉及 `packages/shared`，无数据库迁移，无后端接口变化，不新增依赖。
- 测试：现有 Vue/前端单测保持通过；通过 1440 / 1280 / 1024 三档宽度截图核对两块面板纵向排列、占满整行。