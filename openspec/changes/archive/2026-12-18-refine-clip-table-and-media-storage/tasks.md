# Tasks

## 1. 失败原因可读化（后端接入层）

- [x] 1.1 在 `apps/server/src/integrations/` 新增错误可读化纯函数（如 `provider-error.ts`），解析响应体 JSON 的 `code`/`message` 并映射已知错误码（`Arrearage` 等）为可读中文，未命中时返回 `code：message` 截断，任何分支不透出整段原始 JSON。验证：新增 `provider-error.spec.ts` 覆盖欠费码、未知码与非 JSON 三类输入。
- [x] 1.2 `dashscope-video.adapter.ts` 的 `!response.ok` 分支改用该 helper，错误前缀改为可读文案（如「阿里云百炼视频生成失败：…」），`retryable` 判定不变。验证：更新 `dashscope-video.adapter.spec.ts`，断言失败信息不含原始 JSON 响应体。
- [x] 1.3 `cloud-image.adapter.ts` 的 `!response.ok` 分支同样改用 helper。验证：更新 `cloud-image.adapter.spec.ts`，断言失败信息可读且不含原始响应体。

## 2. 媒体存储 key 统一到每剧本目录（后端，仅新文件生效）

- [x] 2.1 `views/product-view.jobs.ts` 的角色设定图 key 从 `.../views/<itemId>.<ext>` 改为 `.../generations/<generationId>/characters/<itemId>.<ext>`。验证：更新 `product-view.jobs.spec.ts` 与 `product-view.service.spec.ts` 的 key 断言。
- [x] 2.2 `references/reference-image.service.ts` 的 `referenceImageStorageKey` 增加 `role` 参数，把任务级首帧与参考图分别落到 `.../references/first-frame/` 与 `.../references/reference/`。验证：更新 `reference-image.service.spec.ts`，覆盖两种 role 的 key。
- [x] 2.3 `clips/shot-reference.jobs.ts` 的分镜参考图 key 从 `video-studio/shots/<id>/<shotIndex>/<role>/<id>.<ext>` 改为 `video-studio/generations/<id>/shots/<shotIndex>/<role-dir>/<id>.<ext>`（`first_frame`→`first-frame`）。验证：更新 `shot-reference.service.spec.ts` 与 `shot-reference-job.service.spec.ts`。
- [x] 2.4 `clips/video-clip-job.service.ts` 的分镜视频 key 从 `video-studio/clips/<id>/<clipId>.mp4` 改为 `video-studio/generations/<id>/clips/shot-<NN>/<clipId>.mp4`（`<NN>` 为 `shotIndex + 1` 两位零填充）。验证：更新或新增 clips 落盘 key 断言，`pnpm --filter @knowframe/server typecheck` 通过。

## 3. 镜头素材表（前端）

- [x] 3.1 `ClipProgressTable.tsx` 删除「再次计费」复选框列及 `selected`/`onSelectionChange`/`selectionDisabled` props，并把「失败原因」列移动到最后一列（`处置` 等操作列之后）。验证：`pnpm --filter @knowframe/web typecheck` 通过，组件相关测试更新。
- [x] 3.2 `ClipGenerationOptions.tsx` 移除 `selected`/`onSelectionChange` 透传；`GenerationEditor.tsx` 删除 `regenerateClipIds` 状态与 `buildClipRenderFields` 中的多选 `redo` 派生，单镜头「重新生成」仍走 `handleRender([clip.id])`。验证：`pnpm --filter @knowframe/web typecheck` 通过，相关 hook/纯函数测试更新。
- [x] 3.3 如 `canRegenerateClip` 已无调用方则移除，并同步清理 `video-clips.test.ts` 中对应断言。验证：`pnpm --filter @knowframe/web test -- video-clips` 通过。

## 4. 文档

- [x] 4.1 更新 `apps/server/src/modules/video/README.md` 的「存储 key」表，把角色设定图、首帧图与参考图、镜头素材、分镜参考图/首帧四项改为新 key 规则。验证：核对改后的 key 与实现一致。

## 5. 全量校验

- [x] 5.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，全部通过。