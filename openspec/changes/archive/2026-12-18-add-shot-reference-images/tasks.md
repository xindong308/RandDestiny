# Tasks

## 1. shared：多模态改为图像生成格式

- [x] 1.1 在 `model-settings.constants.ts` 把 `modelApiFormatsOfKind(MULTIMODAL)` 改为返回 `DASHSCOPE_IMAGE`；`model-settings.schema.ts` 的 `MultimodalModelEntrySchema` 改用图像生成能力字段，并将 `EXPECTED_KIND[SHOT_REFERENCE_IMAGE]` 改为 `IMAGE`。验证：`pnpm --filter @knowframe/shared typecheck` 通过。
- [x] 1.2 更新 shared 测试：`modelApiFormatsOfKind(MULTIMODAL)` 返回 `DASHSCOPE_IMAGE`，`SHOT_REFERENCE_IMAGE` 期望图像模型，多模态出图格式合法样例通过。验证：`pnpm --filter @knowframe/shared test` 通过。

## 2. 前端：修复保存丢类型并支持多模态出图

- [x] 2.1 在 `model-settings-form.ts` 的 `toRequestModel` 增加 `MULTIMODAL` 分支，并把兜底改为保留 `model.kind`（不再硬写 `kind: llm`）；`newModel`/`toFormValues` 兼容多模态图像能力字段，`EXPECTED_KIND[SHOT_REFERENCE_IMAGE]` 改为 `IMAGE`。验证：`pnpm --filter @knowframe/web typecheck` 通过。
- [x] 2.2 更新 `model-settings-form.test.ts`：保存多模态模型后类型仍为多模态（不被转文本）。验证：`pnpm --filter @knowframe/web test` 通过。

## 3. server：分镜参考图实体、接口与 AI 生成

- [x] 3.1 新增 `video-shot-reference.entity.ts` 与迁移（表 `video_shot_references`）。
- [x] 3.2 新增 controller/service：查询、上传、删除、AI 生成提交与媒体读取；AI 生成走 `video-shot-reference` 队列处理器。
- [x] 3.3 集成 `clip-plan`：逐镜头优先使用该分镜参考图/首帧作为画面参考。
- [x] 3.4 补 service/processor 单测（上传、AI 生成正常/失败重试/耗尽、重新生成幂等）。

## 4. 前端：分镜表列与重新生成

- [x] 4.1 `ClipProgressTable` 新增「参考图/首帧」列（上传/AI 生成/预览/删除），`canRetryClip` 改为任意状态可重试，`scroll.x` 调大并加 `onWheel` 把垂直滚轮映射为横向滚动（无需拖动滚动条），顶部加批量 AI 生成入口。
- [x] 4.2 更新 web 纯函数测试（`canRetryClip` 全状态、参考图列相关纯函数）。

## 5. 文档与全量校验

- [x] 5.1 更新 video/README（存储 key、新队列、接口）与根 README。
- [x] 5.2 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。