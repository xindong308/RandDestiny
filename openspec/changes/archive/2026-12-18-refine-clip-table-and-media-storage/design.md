# Design

## Context

镜头素材表由 `ClipProgressTable`/`ClipGenerationOptions`/`GenerationEditor` 三层组合而成；「再次计费」复选框把选中的 clip id 写入 `regenerateClipIds`，为主「生成」提供批量重做，单条「重新生成」则把 `[clip.id]` 作为 `regenerateClipIds` 提交。失败原因 `clip.error` 来自 `video-gen`（DashScope）或 `image-gen`（云端图像）适配器，当前在 `!response.ok` 分支把 `response.text()`（原始响应体）直接拼进错误信息。媒体存储 key 分散在 `views/`、`references/`、`shots/`、`clips/` 四个顶层目录，角色区分靠英文 role 或数据库 role 字段、文件名多为 UUID。详见 proposal.md - Why。

## Goals / Non-Goals

**Goals:**
- 让失败原因既「可读」又「短」，不把厂商原始 JSON 透出到前端与日志里的业务错误字段。
- 收敛本地媒体 key 到按生成任务组织的可读目录结构，新文件即写即生效。
- 移除「再次计费」复选框列，保留单镜头「重新生成」能力，后端契约不变。

**Non-Goals:**
- 不改 `regenerateClipIds` 的服务端语义或 shared schema（单镜头重做仍复用该字段）。
- 不迁移/回填历史 `storageKey`，旧文件按原 key 继续可读。
- 不动渲染成片（`renders/`）、上传成片（`uploads/`）、补边配图（`clip-inputs/`）与参考图片（`input.<ext>`）的 key。
- 不改媒体读取与范围流式的对外 API。

## Decisions

### 1. 失败原因可读化：新增一个纯函数 helper，适配器统一复用

在 `apps/server/src/integrations/` 下新增一个无副作用的错误可读化 helper（例如 `provider-error.ts`），输入 `(status, rawBodyText)`，输出可读短句：

- 先尝试把 `rawBodyText` 解析为 JSON，提取 `code` 与 `message`。
- `code` 命中已知映射（如 `Arrearage` → 「账户欠费，请先充值并确认账户状态后重试」）时用映射文案；未命中但有 `message` 时返回 `code：message` 的截断文本；既不是 JSON 也没有可用字段时退回 `服务返回 HTTP <status>`。
- 任何分支都不得把整段原始响应体拼进结果；对 `message` 做长度上限截断。

在 `dashscope-video.adapter.ts` 与 `cloud-image.adapter.ts` 的 `!response.ok` 分支改用该 helper，前缀改为可读的自然语言（`阿里云百炼视频生成失败：…`、`云端图像生成失败：…`）。`retryable` 仍按 HTTP 状态码判定，不因文案变化而改变。

**替代方案**：在前端渲染时再映射 error 文案。放弃——错误会先入库（`clip.error`）并被日志返回，改在后端才能让存储值本身可读。

### 2. 移除「再次计费」列，保留单镜头重做

- `ClipProgressTable` 删除「再次计费」复选框列及其 `selected`/`onSelectionChange`/`selectionDisabled` props，并把「失败原因」列从第 3 列移到最后一列（`处置` 等操作列之后）。
- `ClipGenerationOptions` 不再透传 `selected`/`onSelectionChange`。
- `GenerationEditor` 删除 `regenerateClipIds` 状态与 `buildClipRenderFields` 中的多选 `redo` 派生；主「生成」不再携带用户手工勾选的集合，单镜头「重新生成」仍通过 `handleRender([clip.id])` 提交 `regenerateClipIds=[clip.id]`。
- 保留 `canRetryClip`；`canRegenerateClip` 若仅服务复选框，则一并移除（对应测试同步清理）。

### 3. 媒体存储 key 统一到每剧本目录

以 `video-studio/generations/<generationId>/` 为根，新 key 规则如下（`<NN>` 为 `shotIndex + 1` 的两位零填充）：

| 内容 | 旧 key | 新 key |
| --- | --- | --- |
| 角色设定图 | `video-studio/generations/<id>/views/<itemId>.<ext>` | `video-studio/generations/<id>/characters/<itemId>.<ext>` |
| 任务级首帧 | `video-studio/references/<id>/<imageId>.<ext>` | `video-studio/generations/<id>/references/first-frame/<imageId>.<ext>` |
| 任务级参考图 | `video-studio/references/<id>/<imageId>.<ext>` | `video-studio/generations/<id>/references/reference/<imageId>.<ext>` |
| 分镜首帧 | `video-studio/shots/<id>/<shotIndex>/first_frame/<referenceId>.<ext>` | `video-studio/generations/<id>/shots/<shotIndex>/first-frame/<referenceId>.<ext>` |
| 分镜参考图 | `video-studio/shots/<id>/<shotIndex>/reference/<referenceId>.<ext>` | `video-studio/generations/<id>/shots/<shotIndex>/reference/<referenceId>.<ext>` |
| 分镜视频 | `video-studio/clips/<id>/<clipId>.mp4` | `video-studio/generations/<id>/clips/shot-<NN>/<clipId>.mp4` |

- 角色设定图 key 函数在 `views/product-view.jobs.ts`；任务级参考图在 `references/reference-image.service.ts`（需把 `role` 传入 key 函数并按 role 映射为 `first-frame`/`reference`）；分镜参考图在 `clips/shot-reference.jobs.ts`；分镜视频在 `clips/video-clip-job.service.ts`（已可拿到 `clip.shotIndex`）。
- 目录段承担可读语义，文件名保留唯一 id（UUID）后缀以保证多轮生成不冲突；“可读性”主要由 `characters/`、`references/first-frame|reference/`、`shots/<shotIndex>/first-frame|reference/`、`clips/shot-NN/` 提供。

## Risks / Trade-offs

- [旧文件不改、新旧 key 并存] → 读取始终走数据库记录的 `storageKey`，旧记录仍指向旧 key，可读；仅本地磁盘肉眼浏览时新旧布局并存，单机开发可接受。
- [Fat 文件名仍含 UUID、非全中文] → 目录结构已承载分类与镜头可读性，且避免引入非 ASCII 文件名在 Windows/存储 key 上的转义与冲突问题。
- [错误码映射不完整] → 只映射高频已知码，未命中时退回 `code：message`（截断）而非原始 JSON，不会重新泄漏整段响应体。

## Migration Plan

- 无数据库迁移（不新增/修改列），不改 shared 契约。
- 存储 key 仅对「新写入」生效：上线后新生成的设定图/参考图/分镜视频落到新目录；历史记录继续按旧 `storageKey` 读取。
- 同步更新 `apps/server/src/modules/video/README.md` 的「存储 key」表与相关示例，避免文档与实现背离。