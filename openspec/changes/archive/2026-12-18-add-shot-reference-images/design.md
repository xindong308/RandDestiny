# Design

## Context

- 分镜实体 `VideoShot` 只有时间轴与画面/台词描述，没有分镜级图片。
- 现「首帧图 + 参考图」是任务级，首帧只作用第一段（见 `clip-plan.ts`）。
- 「多模态」此前被错误定义为 `OPENAI_CHAT`（文本输出），且前端 `toRequestModel` 兜底把多模态硬写为 `llm`。

## Goals / Non-Goals

- Goal：每个逐镜头分镜一张「参考图/首帧」可上传/AI 生成；任意状态可重新生成；多模态模型能出图且保存不丢类型。
- Non-Goal：整段一次生成不做分镜级参考图；不改任务级首帧/参考图的既有语义。

## Decisions

### 1. 分镜参考图生成走图像模型

- `SHOT_REFERENCE_IMAGE` 的 `EXPECTED_KIND` 改为 `IMAGE`（`shared`、`web`、`server` 三处一致），AI 出图复用 `dashscope-image`（支持参考图/首帧）。

### 1b. 修正「多模态」遗留

- `modelApiFormatsOfKind(MULTIMODAL)` 返回 `[DASHSCOPE_IMAGE]`（不再返回 `OPENAI_CHAT`），使多模态模型出图。
- `toRequestModel` 增加 `MULTIMODAL` 分支（并新增兜底保留 `model.kind`，而非硬写 `llm`），修复多模态保存后被转文本的 bug。
- `MultimodalModelEntrySchema.apiFormat` 改为 `z.literal(DASHSCOPE_IMAGE)` 并带参考图/编辑能力字段。

### 2. 分镜参考图/首帧（合一）数据模型

- 新实体 `VideoShotReferenceEntity` → 表 `video_shot_references`，单行即某分镜当前图：
  - `id`（uuid 主键）、`generationId`、`shotIndex`、`storageKey`、`sha256`、`source`（`user`/`ai`）、`status`（`none`/`pending`/`running`/`succeeded`/`failed`）、`error`、时间列。
- 存储 key：`video-studio/shots/<generationId>/<shotIndex>/reference.<ext>`（首帧与参考图同图）。
- 迁移新增表；实体按模块自动发现。

### 3. AI 生成方案（图像模型直出图）

- 输入：分镜 `visual + caption`、出场角色已确认设定图（按 `characterNames`）、**上一分镜已生成的参考图**（首分镜无）、任务 `videoPrompt`。
- 生成：调用图像生成接入（`dashscope-image`，支持参考图/首帧），one-step 出图；不重读上一分镜视频（成本高且可能未生成）。
- 异步：新队列 `video-shot-reference`，任务 `shot-reference-generate`，幂等键 `<generationId>-shotref-<shotIndex>-<attempt>`；先落库 `pending` 再投递，回报按前置状态条件更新。
- 失败重试耗尽标 `failed`；复用与「角色设定图」一致的图像生成 mock 适配器。

### 4. 分镜生成画面前置

- 逐镜头 `planClipInputs` 优先使用该分镜的「参考图/首帧」作为首帧/参考；未提供时回退原任务级首帧/参考图逻辑。

### 5. 前端

- `ClipProgressTable` 新增「参考图/首帧」列（上传、AI 生成、预览、删除）。
- 「重新生成」对全部状态可用（放宽 `canRetryClip`）。
- `scroll.x` 增至约 1100，列固定最小宽；监听表格 `wheel` 事件，把鼠标垂直滚动映射为 `scrollLeft`，实现滚轮横向滚动查看。
- 顶部提供「批量 AI 生成缺失参考图」按钮。

## Risks / Trade-offs

- 多模态与图像模型在 `dashscope-image` 上重叠：多模态强调「参考图/首帧输入」，图像模型是出图能力的宿主；两者可共存，不破坏既有图像模型。

## Migration Plan

- 新增 `video_shot_references` 迁移；`.env.example` 无需新增；README 同步队列与存储 key。