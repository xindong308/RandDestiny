# Proposal

## Why

「生成前审核」目前是强制关卡：用户点「保存并审核」后，`VideoReviewAssetsService` 会把角色设定图、首帧与参考图逐张交给云端「视频分析」模型做画面核验，再把文字证据交给审核 bot 出评分表。该图片核验一旦失败，`describe()` 会把真实错误（模型未配置/密钥缺失、API 格式不对、请求超时、请求体过大、返回不是 JSON 或缺少字段等）全部吞掉，统一包装成「素材画面分析失败，请稍后重新审核」，既没写日志也没透出原因；且 `requireProductionReview` 会在提交镜头生成时强制校验审核版本 hash，未审核或审核失败就无法继续生成。对单用户本机创作而言，这让一次外部模型故障直接卡死整个制作链路。

## What Changes

- 生成前审核改为**可选**：提交镜头生成不再强制要求「审核版本一致」，未审核也能直接进入下一步；仍强制要求全部角色设定图已确认。
- 用户选择审核、但素材画面分析失败时**如实透出失败原因**：未配置视频分析模型提示「未配置模型」，请求失败 / 超时 / 返回异常分别显示对应原因，不再统一报「素材画面分析失败」。
- 审核入口、脚本初审与自动修订保持现状不变。
- 前端在未审核时显示提示（「当前内容尚未经过 Bot 审核」），生成按钮直接可用（`确认生成` 弹窗仍保留，用于展示生成方式与既有修改建议）。

## Capabilities

### New Capabilities

（无。）

### Modified Capabilities

- `video-generations`: 删除「只有与审核版本一致的内容才能提交镜头生成」，新增「提交镜头生成仅要求设定图确认」与「生成前审核素材画面核验失败时如实透出原因」两条 Requirement。

## Impact

- 代码：
  - `apps/server/src/modules/video/studio/video-generation.service.ts`（`render` 提交前移除 `requireProductionReview` 的强制阻断）。
  - `apps/server/src/modules/video/studio/video-studio-job.service.ts`（`generateClips` 移除 `requireProductionReview`）。
  - `apps/server/src/modules/video/studio/video-review-assets.service.ts`（`describe` 出错时透出具体原因：未配置模型 / 请求失败 / 超时 / 返回异常，不再换成固定「素材画面分析失败」文案；保留底层 `cause` 供日志定位）。
  - `apps/web/src/features/video-studio/components/GenerationEditor.tsx` 及 `production-review.ts`（生成按钮不再依赖「已审核」，未审核时展示提示）。
- 契约：不涉及 `packages/shared` 变更，无需数据库迁移，无新接口、无新增依赖。
- 规格：删除 `video-generations` 中 1 条 Requirement，新增 2 条 Requirement。