# Design

## Context

「模型设置」承载三类模型配置：各环节 AI 引擎、自定义大模型接口、镜头生成模型目录。初版用三张 `size="small"` 的 `Card` 平铺，自定义模型的启用是 `Switch`、字段始终展开，页面缺乏层次。

约束：前后端契约只在 `packages/shared`；前端服务端数据统一走 TanStack Query；组件样式优先作用域化；保存 / 乐观锁 / 测试连接已由既有纯函数与接口承担，本轮不改。

## Goals / Non-Goals

**Goals:**

- 让「模型配置」的落脚点统一为下拉框：引擎与运行方式都通过 `Select` 选择。
- 用顶部概览横幅把当前生效状态一眼带出，分区给页面清晰的层次。
- 视觉上区别于其余页面（深色横幅 + 编号分区），但仍沿用 Ant Design 组件与品牌蓝。

**Non-Goals:**

- 不改动 `packages/shared` 契约、后端接口、回退链与保存语义。
- 不改动镜头渲染 / 视频分析等其他页面。
- 不引入外部字体或图片资源。

## Decisions

### 1. 运行方式用下拉框映射布尔值

自定义模型的 `enabled` 仍是布尔字段，前端用 `Select`（`local` / `custom`）呈现为「本地引擎 / 自定义大模型」，`onChange` 映射回 `enabled`；`buildUpdateRequest` 与 `findFormProblem` 不变，避免触碰契约与校验。

### 2. 概览横幅由前端派生，不新增接口

四张概览卡（全局默认引擎、脚本·分析、角色设定图、镜头模型数）完全从 `ModelSettingsView` 与当前表单值派生，不新增 `meta` 字段，避免一次纯展示改动扩大后端面。

### 3. 样式作用域化为 `model-settings.css`

新增 `features/model-settings/model-settings.css` 统一控制台视觉，仅在模型设置页生效；沿用全局 CSS 变量与品牌蓝，保持与其它页面一致的分层。

## Risks / Trade-offs

- **[纯展示改动范围小]** → 契约与接口不变，已有前端与后端单测全部通过；风险仅在于视觉主观偏好，已通过浏览器实渲确认无运行时错误。

## Migration Plan

无需迁移；前端直接上线。

## Open Questions

无。