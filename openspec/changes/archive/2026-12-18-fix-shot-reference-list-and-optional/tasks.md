# Tasks

## 1. 定位并修复列表 500（后端）

- [x] 1.1 复现「读取分镜参考图失败：服务器内部错误」，通过 `requestId` 关联服务端异常日志，确认 `ShotReferenceService.list` 抛出 500 的原始异常。验证：能给出明确异常栈与根因描述。
- [x] 1.2 按根因做最小修复（映射/时间列/枚举/数据兜底等），确保合法数据下列表稳定返回。验证：复现用例从 500 变为正常列表。

## 2. 列表成功路径回归测试（后端）

- [x] 2.1 在 `__test__/shot-reference.service.spec.ts` 补 `list` 成功路径测试：空列表返回 `[]`，有记录时返回与 mapper 结构一致的数组（含 `mediaUrl`、`role`、时间 ISO 串等）。验证：`pnpm --filter @knowframe/server test -- shot-reference` 通过。

## 3. 分镜参考图/首帧可选（前端）

- [x] 3.1 `ClipGenerationOptions.tsx` 把「批量 AI 生成参考图」标注为可选并弱化视觉权重（文案/样式调整）。验证：`pnpm --filter @knowframe/web typecheck` 通过，页面文案含「可选」。
- [x] 3.2 `ShotReferenceCell.tsx`（或附近文案）补「参考图/首帧可选」提示，无图时不暗示必填。验证：组件渲染符合预期，类型检查通过。

## 4. 全量校验

- [x] 4.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，全部通过。