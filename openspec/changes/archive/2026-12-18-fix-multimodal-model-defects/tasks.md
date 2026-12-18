# Tasks

## 1. shared：运行摘要补充分镜参考图环节

- [x] 1.1 在 `packages/shared/src/schemas/video-studio.schema.ts` 的 `VideoStudioModelSummarySchema` 增加 `shotReferenceModel`（`StudioModelBriefSchema.nullable()`）字段，`configured` 增加 `SHOT_REFERENCE_IMAGE` 布尔字段；同步修正 `packages/shared/src/constants/model-settings.constants.ts` 中 `isApiFormatAllowedForKind` 的过时注释（多模态沿用图像生成格式）。验证：`pnpm --filter @knowframe/shared typecheck` 通过。
- [x] 1.2 更新 shared schema 测试，覆盖 `VideoStudioModelSummary` 含 `shotReferenceModel` 与 `configured['shot-reference-image']`。验证：`pnpm --filter @knowframe/shared test` 通过。

## 2. server：旧多模态条目迁移与文案 / 摘要修正

- [x] 2.1 在 `apps/server/src/modules/video/settings/model-settings.repository.ts` 的 `normalizePayload` 中，把 `kind=multimodal` 且 `apiFormat=openai-chat-completions` 的旧条目归一化为 `dashscope-image`，并补齐 `supportsReferenceImages` / `supportsEdit` / `editModel` 默认值。
- [x] 2.2 在 `apps/server/src/modules/video/settings/model-runtime-config.service.ts` 修正 `CAPABILITY_HINT[SHOT_REFERENCE_IMAGE]` 为「图像模型」，并在 `summary()` 返回 `shotReferenceModel` 与 `configured['shot-reference-image']`。
- [x] 2.3 更新 server 测试：旧多模态条目不回退空配置、未配置分镜参考图时不显示「多模态」、`video-studio/meta` 摘要含分镜参考图环节。验证：`pnpm --filter @knowframe/server test -- model-settings model-runtime` 通过。

## 3. web：多模态能力配置界面与注释

- [x] 3.1 在 `apps/web/src/features/model-settings/components/AddModelModal.tsx` 把图像能力字段的显示条件放宽到 `IMAGE || MULTIMODAL`，并修正 `apps/web/src/features/model-settings/model-settings-form.ts` 中 `apiFormatsOfKind` 的过时注释。
- [x] 3.2 更新 web 测试，覆盖多模态模型显示参考图 / 编辑能力字段。验证：`pnpm --filter @knowframe/web test -- model-settings` 通过。

## 4. 文档与全量校验

- [x] 4.1 如涉及对外摘要与错误文案，同步更新根 README 与 `apps/server/src/modules/video/README.md`。
- [x] 4.2 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。