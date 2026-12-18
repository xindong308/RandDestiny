# Proposal

## Why

生成任务页在逐镜头模式下报「读取分镜参考图失败：服务器内部错误」，说明 `GET /video-generations/:id/shot-references` 在运行时抛出未捕获异常（非业务错误）。同时，镜头素材表的「参考图/首帧」列用醒目的上传/AI 按钮与「批量 AI 生成参考图」入口呈现，暗示每个分镜都需要参考图/首帧；而实际上分镜参考图与首帧应当是可选的——不提供任何一张也不影响镜头生成。

## What Changes

- 修复分镜参考图列表接口的运行时 500：定位并修复 `ShotReferenceService.list` 的未捕获异常，并补上「列表成功返回」的回归测试（当前仅覆盖 404 分支）。
- 明确「分镜参考图与首帧」为可选：任何分镜都可不提供任何首帧/参考图并正常生成；前端去掉强制感（弱化或重新标注批量生成入口为「可选」）。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `video-clips`: 明确「分镜参考图与首帧」为可选（每镜头最多 3 张，但可不提供任何一张），并保证参考图/首帧列表读取正常返回。

## Impact

- 后端：`apps/server/src/modules/video/clips/shot-reference.service.ts`（列表读取修复与异常兜底）、`apps/server/src/modules/video/__test__/shot-reference.service.spec.ts`（补列表成功路径测试）。
- 前端：`apps/web/src/features/video-studio/components/ClipGenerationOptions.tsx`（「批量 AI 生成参考图」入口的可选定位/文案）、可能涉及 `ShotReferenceCell.tsx` 的可选提示。
- 契约：`packages/shared` 无变更；数据库无迁移（除非定位到数据/存储层面问题，届时单独评估）。