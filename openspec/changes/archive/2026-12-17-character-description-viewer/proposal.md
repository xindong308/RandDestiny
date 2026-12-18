# Proposal

## Why

角色设定图面板目前只展示已生成的设定图和若干操作，用户看不到角色的「人设描述」（persona）。当用户不想调用平台内图像模型、而是想拿着角色形象描述去别的平台自己生成三视图时，缺少一个查看和复制描述的入口。

## What Changes

- 在「角色设定图」面板的每个角色卡上增加「形象描述」按钮。
- 点击后弹出描述弹窗，展示该角色的形象描述（脚本产出的人设 `persona`），并提供「复制」按钮，方便用户粘贴到第三方平台生成三视图。
- 角色没有形象描述时，弹窗明确提示未填写。

## Capabilities

### New Capabilities

（无。）

### Modified Capabilities

- `video-product-views`: 新增一条 Requirement「查看角色形象描述」，约束每个角色可查看并复制人设描述。

## Impact

- 代码：`apps/web/src/features/video-studio/components/ProductViewsPanel.tsx`（新增按钮与描述弹窗）。
- 契约：不涉及 `packages/shared`，复用现有 `characters[].persona` 字段，无数据库迁移、无后端接口变化、不新增依赖。
- 测试：现有前端单测保持通过；补充描述弹窗的复制与空描述展示的单测。