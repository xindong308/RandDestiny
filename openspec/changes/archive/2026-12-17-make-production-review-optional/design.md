# Design

## Context

动机见 proposal.md。现状要点：

- 生成视频页的「生成前审核」由 `VideoScriptReviewService.run()` 执行：先生成前素材（`data.production`）会 `referenceImages.loadForRender()` 取原图/首帧/参考图与已确认设定图，再 `VideoReviewAssetsService.describe()` 调 `AGENT_PORT.analyzeVideo` 逐图产出文字证据，最后交给 `REVIEWER_PORT.review()` 出评分表。
- 提交镜头生成的两处入口 `VideoGenerationService.render()` 与 `VideoStudioJobService.generateClips()` 都调用 `requireProductionReview()`：若 `productionHash` 与当前内容/素材不一致就抛「Bot 审核」错误，未审核无法生成。
- 角色设定图确认是独立硬前置：`prepareDraft()` 内已单调用 `isProductViewsConfirmed()` 校验，与审核无关，可保留。
- `VideoReviewAssetsService.describe()` 的 catch 丢弃了 `cause`（真实失败原因），只复抛固定文案。

## Goals / Non-Goals

**Goals:**

- 生成前审核变为可选：未审核、审核过期，都不阻断镜头生成；设定图确认仍是硬前置。
- 素材画面核验失败时如实透出具体原因（未配置模型 / 请求失败 / 超时 / 返回异常），不吞掉、不换成含糊文案。

**Non-Goals:**

- 不改脚本初审、自动修订、定向优化与审核建议逻辑。
- 不新增「跳过审核」的显式标记字段或接口；审核状态沿用现有 `productionReviewCurrent` 与 `scriptReview`。
- 不改变角色设定图确认语义。

## Decisions

### 1. 只在「提交镜头生成」处移除审核阻断，保留版本追踪

- 从 `VideoGenerationService.render()` 与 `VideoStudioJobService.generateClips()` 删除 `requireProductionReview(...)` 调用；`requireProductionReview` 随之删除。
- 保留 `isProductionReviewed()`：`get()` 仍在用它计算 `productionReviewCurrent`，前端据此展示「审核是否仍对应当前内容」。
- 理由：把「是否允许继续」与「审核状态追踪」解耦，改动最小、不破坏现有 `productionReviewCurrent` 展示与测试。
- 备选：引入 `skipReview` 请求字段让后端显式区分 —— 增加契约与状态复杂度，单用户场景无必要。

### 2. 素材画面核验失败如实透出原因，不降级、不跳过

- `VideoReviewAssetsService.describe()` 的 catch 不再把底层错误统一替换成「素材画面分析失败，请稍后重新审核」，而是透出底层 `IntegrationError` 的具体 message 并保留 `cause`：
  - 未配置视频分析模型 → 「未配置视频分析模型，请先到模型设置中配置」；
  - 请求失败 / 超时 → 「视频分析请求失败 / 超时」及底层网络原因（`describeNetworkError`）；
  - 返回异常（非 JSON / 缺字段 / 结构不符）→ 「视频分析返回异常」及解析原因。
- 底层 `OpenAiCompatibleAgentAdapter.complete()` 已经分别抛出这几类具体文案，`describe()` 只需透传其 message + cause，无需在 describe 内自行枚举分支。
- 核验失败时整次生成前审核按原状判为失败（`markFailed` 落库的 `scriptReviewError` 即具体原因）；由于「生成前审核可选」，失败不阻断用户「不审核直接生成」。
- 不采用「降级继续审核 / 未配置短路跳过」方案。

理由：真实、可操作的原因比含糊文案更有用；用户可据此补配置或重试，也可直接跳过审核生成；改动集中在 `describe()` 的 catch，无需新增协议分支。

### 3. 前端生成按钮与审核解耦，未审核只提示

- `GenerationEditor.tsx` 中生成按钮的显示条件从「`matchesReviewedDraft`（已审核且一致）」改为「`result.ok`（草稿合法）+ `viewsConfirmed` + 参考图已读取 + 引擎可用」。
- 未审核（`productionReviewCurrent` 为假）时，在提交栏或审核区展示 `Alert` 提示「当前内容尚未经过 Bot 审核，可直接继续生成」；审核后内容有变化则提示「已偏离最近一次审核版本」。
- `matchesReviewedDraft` 仍保留，供 `ScriptReviewPanel` 判断「审核是否已过期、是否提示重新审核」，不再参与按钮禁用。

理由：符合「直接下一步 + 提示」的交互预期；保留「保存并审核」入口让用户按需主动审核。

## Risks / Trade-offs

- [未审核直接生成可能产出素材/运镜有明显缺口] → 前端始终展示明确提示，审核入口仍可见可一键触发；叙事节奏等强问题仍有脚本初审兜底。
- [画面核验失败时审核判为失败，用户看不到评分表] → 失败信息如实、可操作（未配置 / 请求失败 / 超时 / 返回异常）；且生成前审核可选，用户可直接生成，或修好核验后重试。
- [`productionReviewCurrent` 语义变化可能影响既有测试] → 删除 `requireProductionReview` 后重点回归 `video-generation.service.spec.ts` 与 `video-studio.processor.spec.ts` 中「未审核/审核过期仍可生成」相关断言，改为「不阻断」预期。

## Migration Plan

- 纯后端 + 前端改动，无 `packages/shared` 契约变更、无数据库迁移、无新增依赖。
- 回滚：恢复两处 `requireProductionReview(...)` 调用与 `generateClips()`/`render()` 的原阻断逻辑；前端恢复以 `current` 门控生成按钮。

## Open Questions

无。