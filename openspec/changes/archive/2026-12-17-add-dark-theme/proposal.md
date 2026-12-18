# Proposal

## Why

界面目前只有一套浅色主题，而 `apps/web` 的样式里散落着 139 处硬编码色值（`global.css` 37 处、`App.tsx` 主题外的组件 49 处、`model-settings.css` 25 处、`video-workflow.css` 20 处等），既做不到整体换肤，也让夜间写脚本、审片时刺眼。同时「生成视频」页的角色设定图卡片在窄容器里互相挤压：角色标题被截断成「角色…」，上传按钮与「生成 / 历史版本 / 已确认」挤在同一行出现覆盖（见用户截图）。

## What Changes

- 新增主题模式：默认暗色，顶栏提供暗色 / 浅色切换，选择保存在本机并在刷新后沿用；页面底色与原生控件配色随模式设置，避免刷新瞬间闪白。
- 颜色收敛为单一来源：颜色只来自 Ant Design 主题令牌与一套语义化的 `--kf-*` 变量，页面 CSS 与组件内联样式不再直接写具体色值；深、浅两套取值只出现在主题定义处。
- 校准暗色下的对比度：正文、次要文字、边框、分割线与状态标签在深色底上重新取色，保留成功 / 警告 / 错误 / 处理的既有语义。
- 修复角色设定图卡片排版：卡片按可用宽度自动分栏，标题超长时省略并可查看全称，操作按钮允许换行，窄宽度下不重叠、不被裁切。
- 不涉及 **BREAKING**：接口、数据结构与页面流程不变。

## Capabilities

### New Capabilities

- `web-theme`: 前端主题模式（默认暗色、可切回浅色、选择持久化与首屏一致）、颜色令牌作为唯一颜色来源、暗色下的对比度基线。

### Modified Capabilities

- `video-product-views`: 新增一条关于角色设定图卡片排版与操作可见性的要求，既有 Requirement 的内容与语义不变。

## Impact

- 代码：`apps/web/src/app/App.tsx`（主题配置与模式读取）、`apps/web/src/styles/global.css`、`features/*/*.css`、`components/ProductViewCard.tsx`、`components/ProductViewsPanel.tsx`，以及若干写死颜色的组件（`VideoPlayer`、`EditPreview`、`DramaModeFields`、`generation-status`）。
- 契约：不涉及 `packages/shared`，无数据库迁移，无后端接口变化；不新增依赖。
- 测试：现有前端 Vitest 用例保持通过；主题模式的读取与默认值以纯函数加单测覆盖；暗色对比度与排版通过页面实测核对。
