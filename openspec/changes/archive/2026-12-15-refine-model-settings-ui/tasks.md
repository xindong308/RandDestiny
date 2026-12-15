# Tasks

## 1. 前端重构

- [x] 1.1 新增 `features/model-settings/model-settings.css`，定义概览横幅、编号分区、引擎瓷砖与吸底保存条的作用域样式
- [x] 1.2 重写 `ModelSettingsPage.tsx`：去掉重复的页头，统一加载 / 空 / 错误状态布局
- [x] 1.3 重写 `ModelSettingsPanel.tsx`：新增顶部概览横幅与吸底保存条，保持保存 / 乐观锁 / 测试连接逻辑不变
- [x] 1.4 重写 `EngineSettingsCard.tsx` 为「01 · 各环节 AI 引擎」分区，全局与三环节引擎统一用下拉框
- [x] 1.5 重写 `CustomModelCard.tsx` 为「02 · 自定义大模型接口」分区，运行方式改为下拉框、选中自定义后就地展开字段
- [x] 1.6 重写 `ClipModelCatalogCard.tsx` 为「03 · 镜头模型目录」分区，保留增删能力

## 2. 验证

- [x] 2.1 通过 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm format:check`
- [x] 2.2 浏览器实渲 `/settings/models` 无控制台错误，DOM 含概览横幅 + 3 分区 + 3 引擎瓷砖 + 5 下拉 + 保存按钮

## Workflow follow-up

- 评审通过后运行 `openspec archive refine-model-settings-ui`，把增量并入 `openspec/specs/model-settings/spec.md`。