# Design

## Context

`GET /video-generations/:id/shot-references` 走 `ShotReferencesController.list` → `ShotReferenceService.list`：先 `findOrFail` 确认任务存在，再 `referenceRepository.find` 取该任务的参考图并 `rows.map(toShotReference)` 返回。控制器、服务、实体、迁移与队列注册均已接线（见 `video.module.ts`），单元测试只覆盖「任务不存在 → 404」，未覆盖列表成功路径。前端逐镜头模式在 `useShotReferences` 查询失败时显示「读取分镜参考图失败：服务器内部错误」（该文案来自 `AllExceptionFilter` 的通用 500 `msg`）。

## Goals / Non-Goals

**Goals:**
- 让列表接口在任何合法数据下都稳定返回，不再因未捕获异常返回 500。
- 让分镜参考图/首帧在 UI 与语义上都明确可选。

**Non-Goals:**
- 不改分镜参考图的上传/AI 生成/删除核心逻辑与「最多 3 张、首帧最多 1 张」约束。
- 不改 packages/shared 契约，不做数据库迁移（除非定位到数据/存储根因，单独评估）。

## Decisions

### 1. 500 根因定位与最小修复

静态审查未发现 `list` 的明显逻辑错误（映射、排序、依赖注入均正常），因此按「先取证、再最小修复」推进：

- 复现时以结构日志中的 `requestId` 关联到 `AllExceptionFilter` 记录的原始异常栈，确认异常来源（多数会是指向数据/表结构/时间列的运行时差异）。
- 修复遵循「最小改动 + 可读兜底」：如为时间列/枚举等映射问题则修正映射；同时为 `toShotReference` 增加防御（时间字段异常时不抛 500，而用稳定缺省或返回可读业务错误），保证合法数据下稳定。
- 补 `ShotReferenceService.list` 的成功路径回归测试（覆盖空列表与有记录两类），避免本次修复回退。

### 2. 分镜参考图/首帧明确可选

- 语义：分镜参考图/首帧本就是「最多 N 张」，不要求每个分镜必须有；CLI 与规格补充「不提供任何一张也可正常生成」的场景，明确可选性。
- 前端：把 `ClipGenerationOptions` 的「批量 AI 生成参考图」入口弱化为可选（例如更名为「可选：批量生成参考图」并降低视觉权重），不在文案/交互上暗示必填；`ShotReferenceCell` 的「参考图/首帧」列保持「无图时给出添加入口」但补上「可选」提示。

## Risks / Trade-offs

- [列表 500 的根因尚未用运行时日志证实] → 首个任务先复现取证，避免盲改；若根因属于数据/迁移缺失，则转为单独的数据修复并回归。
- [「可选」只改文案可能不够直观] → 同时在规格加场景约束、在组件加提示，双保险。

## Migration Plan

- 无数据库迁移、无 shared 契约变更。除非复现确认是表结构/存储数据问题，届时单独评估迁移。