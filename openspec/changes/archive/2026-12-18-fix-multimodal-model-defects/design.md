# Design

## Context

「多模态模型改用 `dashscope-image` 出图」与「分镜参考图走图像模型」这两个变更已经落地，但围绕多模态与分镜参考图的旧语义在几处未同步，见 `proposal.md - Why`。本次只做一致性与兼容性修复，不改变数据表结构。

## Goals / Non-Goals

**Goals:**
- 旧「多模态 + `openai-chat-completions`」条目能安全加载，不再触发整份设置回退空配置。
- 分镜参考图环节的未配置错误提示、运行摘要与多模态能力配置界面与「图像模型」语义对齐。

**Non-Goals:**
- 不改数据库表结构、不新增迁移。
- 不改角色设定图 / 镜头生成等其它环节的模型解析语义。

## Decisions

### 1. 旧多模态条目在读取时归一化，而非数据库迁移

在 `model-settings.repository.ts` 的 `normalizePayload` 中，把 `kind === multimodal` 且 `apiFormat` 为旧值的条目在内存中归一化为图像生成格式，并补齐 `supportsReferenceImages` / `supportsEdit` / `editModel` 的默认值。归一化发生在共享 `ModelSettingsSchema` 校验之前，因此旧条目不再令 `safeParse` 失败。

- 理由：读取时归一化是幂等的、无需数据库迁移，且能覆盖「历史数据只读、尚未再次保存」的窗口。
- 备选：写迁移文件逐条改写存量 payload。被否，因为 `app_settings.payload` 是单行 JSON，用 TypeORM 迁移改写整份 JSON 更脆弱且收益低。

### 2. 分镜参考图错误提示与能力配置字段对齐图像模型

- `model-runtime-config.service.ts` 的 `CAPABILITY_HINT[SHOT_REFERENCE_IMAGE]` 由「多模态模型」改为「图像模型」。
- `AddModelModal.tsx` 高级配置把能力字段的显示条件从 `kind === IMAGE` 放宽为 `kind === IMAGE || kind === MULTIMODAL`，其余表单转换逻辑（`toFormValuesOf` / `newModel` / `toRequestModel`）已支持多模态，无需改动。

### 3. 运行摘要补充分镜参考图环节

- `packages/shared` 的 `VideoStudioModelSummarySchema` 增加 `shotReferenceModel`（`StudioModelBriefSchema.nullable()`），并在 `configured` 中增加 `SHOT_REFERENCE_IMAGE` 布尔字段。
- `model-runtime-config.service.ts` 的 `summary()` 填充该环节的默认模型摘要与 `configured` 值（默认模型为图像模型且有密钥）。
- 理由：`video-studio/meta` 是前端判断各环节是否就绪的唯一来源，缺分镜参考图会让前端无法提前提示。

### 4. 过时注释修正

修正 `model-settings.constants.ts` 的 `isApiFormatAllowedForKind` 注释与 `apps/web/.../model-settings-form.ts` 的 `apiFormatsOfKind` 注释，改为「多模态沿用图像生成格式」。

## Risks / Trade-offs

- [旧多模态条目确实不存在时，归一化分支永远不会命中] → 分支为防御性兼容，命中即正确迁移，未命中无副作用。
- [运行摘要新增字段需前后端同时更新] → 按「先 shared 后两端」顺序，避免先行发布导致 schema 校验失败。

## Migration Plan

- 无数据库迁移。
- 部署顺序：先合并 `packages/shared` 契约，再后端、再前端；旧客户端读取新字段时忽略未知字段，向后兼容。