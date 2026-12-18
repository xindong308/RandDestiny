# Design

## Context

回归根因：`GenerationEditor` 把 `current = renderable && matchesReviewedDraft(...)` 作为 `reviewed` 传给 `ClipGenerationOptions`，后者用 `disabled || !reviewed` 禁用「再次计费」与「重新生成」。`matchesReviewedDraft` 要求 `productionReviewCurrent`（必须有生成前审核且哈希匹配），审核可选化后无审核路径恒为 false，导致入口被禁用。

## Goals / Non-Goals

- Goal：让「再次计费」与「重新生成」的可用性 = 页面主「生成」按钮的可用性，与生成前审核解耦。
- Non-Goal：不改主「生成」按钮可用条件；不改「定向优化」（仍由 `unsaved` 门控）；不新增组件端渲染测试基建。

## Decisions

### 1. 用「能否生成」替代「是否已审核」作为禁用条件

- `GenerationEditor` 已计算 `renderable = !reviewBlocked && result.ok && Boolean(draft.script.trim())`，其中 `reviewBlocked` 覆盖「设定图未确认 / 参考图读取失败 / 参考图加载中」。
- 把 `renderable` 作为 `canGenerate` 传给 `ClipGenerationOptions`；`selectionDisabled = disabled || !canGenerate`，其中 `disabled`（组件内）已等于 `props.disabled || !available`。
- 结果与主「生成」按钮条件（`disabled || !viewsConfirmed || !available`，且在 `renderable` 才渲染）对齐，同时不再引用 `reviewed`。

### 2. 移除已无用的 `reviewed` 透传

- `ClipGenerationOptions` 的 `reviewed` prop 删除；`GenerationEditor` 调用点改为 `canGenerate={renderable}`。
- `current`（`matchesReviewedDraft`）在 `GenerationEditor` 内仍用于「审核过期提示」与 `ScriptReviewPanel`，保留不动。

## Risks / Trade-offs

- 无后端语义变化；仅前端入口可用性修正，风险低。

## Migration Plan

无数据库/契约迁移。