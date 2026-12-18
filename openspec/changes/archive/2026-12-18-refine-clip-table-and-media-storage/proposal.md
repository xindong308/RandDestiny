# Proposal

## Why

镜头素材表的「再次计费」复选框列与单条「重新生成」入口在语义上重叠，勾选后聚合重做的交互不直观，反而增加理解成本；「失败原因」列位置靠前且直接透出厂商原始错误（如 `DashScope 返回 HTTP 400：{"request_id":"…","code":"Arrearage",…}`），对使用者不可读。本地媒体（角色设定图、参考图与首帧、分镜视频）虽都落盘，但散落在 `views/`、`references/`、`shots/`、`clips/` 等目录，路径含大量 UUID、英文 role，按剧本排查与回溯困难。

## What Changes

- 前端镜头素材表移除「再次计费」复选框列，仅保留单条「重新生成」入口；后端 `regenerateClipIds` 契约不变（仍用于单镜头重做）。
- 「失败原因」列移动到最后一列，并保持列垂直居中、行高加大。
- 失败原因可读化：DashScope 视频与云端图像适配器把厂商原始错误（HTTP 状态码 + 原始响应 JSON）转换为可读短句，并按已知错误码（如欠费 `Arrearage`）映射中文提示；不把原始响应体整段透出给前端。
- 本地媒体存储 key 统一收敛到按生成任务分目录的层级，并改用可读目录/文件名，使每个剧本的角色设定图、任务级首帧/参考图、分镜首帧/参考图、分镜视频各自隔离。**仅新文件生效**：历史文件按原 key 继续可读、不回填。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `video-clips`: 移除镜头素材表的「再次计费」入口；「失败原因」列定位到最后一列并保证失败原因可读（不再直接透出厂商原始错误）。
- `platform-integrations`: 适配器把外部错误转换为可读的错误信息（已知错误码映射），不直接透出原始响应体。

## Impact

- 前端：`apps/web/src/features/video-studio/components/ClipProgressTable.tsx`（移除再次计费列、失败原因列移至末尾）、`ClipGenerationOptions.tsx`、`GenerationEditor.tsx`（移除多选 `regenerateClipIds` 状态与复选框回传）及相关测试。
- 后端（错误可读性）：`apps/server/src/integrations/video-gen/adapters/dashscope-video.adapter.ts`、`apps/server/src/integrations/image-gen/adapters/cloud-image.adapter.ts` 新增可读化错误转换；相关测试。
- 后端（存储 key）：`apps/server/src/modules/video/views/product-view.jobs.ts`、`references/reference-image.service.ts`、`clips/shot-reference.jobs.ts`、`clips/video-clip-job.service.ts` 的存储 key 生成，以及 `apps/server/src/modules/video/README.md` 的「存储 key」表；对应单测断言同步更新。
- 契约：`packages/shared` 无变更；数据库无迁移（`storageKey` 列结构不变，仅新写入 key 规则变化）。