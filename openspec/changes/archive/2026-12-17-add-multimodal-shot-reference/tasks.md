# Tasks

## 1. shared：新增多模态类型与分镜参考图生成环节

- [x] 1.1 在 `packages/shared` 的 `model-settings.enum.ts` 新增 `ModelKind.MULTIMODAL = 'multimodal'` 与 `ModelSettingCapability.SHOT_REFERENCE_IMAGE = 'shot-reference-image'`。验证：`pnpm --filter @knowframe/shared typecheck` 通过。
- [x] 1.2 更新 `model-settings.constants.ts`（`MODEL_KIND_LABELS`、各环节展示文案与 `kind`，并把 `MULTIMODAL` 的 API 格式映射为 `OPENAI_CHAT`，参考 `qwen4-max`）与 `model-settings.schema.ts`（`EXPECTED_KIND`：分镜参考图生成 → MULTIMODAL）及相关 schema。验证：`pnpm --filter @knowframe/shared typecheck` 通过。
- [x] 1.3 更新 `packages/shared` 的 model-settings schema 测试，覆盖 `multimodal` 类型与 `shot-reference-image` 环节的合法/非法样例。验证：`pnpm --filter @knowframe/shared test` 通过。

## 2. 前端：类型与环节自动展示

- [x] 2.1 确认 `apps/web` 模型设置表单的类型下拉与各环节默认模型下拉由 shared 枚举驱动，自动出现「多模态」与「分镜参考图生成」。验证：`pnpm --filter @knowframe/web typecheck` 通过、`pnpm build` 通过。

## 3. 存储：持久化落点与分镜参考图 key 约定

- [x] 3.1 在 `apps/server/.env.example` 与 README（含 video/README）补充：`STORAGE_PROVIDER=local` + `STORAGE_LOCAL_DIR` 的持久化说明，以及「分镜参考图」object key 约定 `video-studio/shots/<generationId>/<shotIndex>/reference.<ext>`。验证：文档书写一致。

## 4. 全量校验

- [x] 4.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。

## Workflow follow-up

- 归档前确认 `openspec validate --specs` 全部通过。
- 归档时把规格变更同步到 README.md 与 apps/server/src/modules/video/README.md。