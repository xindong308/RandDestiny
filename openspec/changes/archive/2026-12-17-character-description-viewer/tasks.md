# Tasks

## 1. 角色形象描述入口与弹窗

- [x] 1.1 在 `apps/web/src/features/video-studio/components/ProductViewsPanel.tsx` 每个角色卡 `extra` 增加「形象描述」按钮，点击记录当前查看角色名；验证方式为每个角色卡都出现该按钮
- [x] 1.2 新增描述弹窗，从 `generation.characters` 按角色名取 `persona` 展示，并提供复制按钮；验证方式为点击后展示对应角色人设描述

## 2. 空描述与复制反馈

- [x] 2.1 角色 `persona` 为空时弹窗明确提示「未填写形象描述」，不展示空白；验证方式为无描述角色点击后出现提示
- [x] 2.2 「复制」调用剪贴板并给出成功提示，失败时允许手动选中复制；验证方式为复制成功后剪贴板内容等于描述文本

## 3. 全量校验

- [x] 3.1 补充/更新 `ProductViewsPanel` 相关单测，覆盖有描述、空描述与复制行为；`pnpm --filter @knowframe/web test` 通过
- [x] 3.2 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`