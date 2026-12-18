# Tasks

## 1. 后端：移除审核强制阻断

- [x] 1.1 删除 `video-generation.service.ts` 的 `render()` 中 `requireProductionReview(...)` 调用及对应 import，删除 `production-review.ts` 中已无调用方的 `requireProductionReview`（保留 `isProductionReviewed`、`requireRevisionReview`、`productionHash`）。验证：`pnpm --filter @knowframe/server typecheck` 通过，未审核任务调用 `render` 不再抛「Bot 审核」。
- [x] 1.2 删除 `video-studio-job.service.ts` 的 `generateClips()` 中 `requireProductionReview(...)` 调用及对应 import。验证：`pnpm --filter @knowframe/server typecheck` 通过，worker 渲染路径不再因未审核而跳过。
- [x] 1.3 更新 `video-generation.service.spec.ts`、`video-studio.processor.spec.ts` 及 `production-review` 相关单测：将「未审核 / 审核过期 → reject「Bot 审核」」改为「不阻断、正常投递渲染」。验证：`pnpm --filter @knowframe/server test` 通过。

## 2. 后端：素材画面核验失败如实透出原因

- [x] 2.1 修改 `video-review-assets.service.ts` 的 `describe()` catch：不再把底层错误统一替换成「素材画面分析失败，请稍后重新审核」，改为透出具体原因——未配置视频分析模型 → 提示未配置模型，请求失败 / 超时 → 显示对应网络 / 超时原因（`describeNetworkError`），返回异常 → 显示解析 / 缺字段原因；并保留底层 `cause`。验证：更新 `video-review-assets.service.spec.ts`，分别断言未配置、请求失败、超时、返回异常四类场景透出对应文案；`pnpm --filter @knowframe/server test` 通过。
- [x] 2.2 更新 `video-script-review.service.spec.ts`：确认素材画面核验失败时整次生成前审核判为失败，且 `scriptReviewError` 为具体失败原因（不再是「素材画面分析失败」兜底文案）。验证：`pnpm --filter @knowframe/server test` 通过。

## 3. 前端：生成按钮与审核解耦

- [x] 3.1 修改 `GenerationEditor.tsx`：生成按钮显示条件改为「草稿合法 + 设定图已确认 + 参考图已读取 + 引擎可用」，不再依赖 `matchesReviewedDraft`；未审核（`productionReviewCurrent` 为假）时展示「当前内容尚未经过 Bot 审核，可直接继续生成」提示，审核后内容变化时展示「已偏离最近一次审核版本」。验证：`pnpm --filter @knowframe/web typecheck` 通过，未审核时按钮可用且有提示。
- [x] 3.2 保留 `production-review.ts` 的 `matchesReviewedDraft` 仅用于 `ScriptReviewPanel` 判断审核过期提示，更新文件头注释说明职责。验证：`pnpm --filter @knowframe/web typecheck` 与 `pnpm lint` 通过。

## 4. 全量校验

- [x] 4.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。

## Workflow follow-up

- 归档前确认 `openspec validate --specs` 全部通过。
- 归档时把规格变更同步到 README.md 与 apps/server/src/modules/video/README.md。