# Proposal

## Why

镜头素材进度表里，素材状态与失败原因挤在同一列，长错误（如「生成超时」）可读性差；同时分镜参考图 / 首帧目前是「每个镜头一张、合一」，无法表达「一张首帧 + 若干参考图」的组合。用户希望每个镜头最多 3 张参考类图片，首帧与参考图都能手动上传或 AI 生成。

## What Changes

- 镜头素材进度表：状态列只显示状态标签，失败原因在独立一列展示；每列垂直居中，行高加大。
- 分镜参考图 / 首帧从「每镜头一张（首帧与参考图合一）」扩展为「每镜头最多 3 张」：首帧最多 1 张，参考图若干，合计不超过 3 张；首帧与参考图都可上传或 AI 生成。
- 参考图 / 首帧列的上传入口改用「十字虚线方框」样式。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `video-clips`: 修改「分镜参考图与首帧」需求（多张、首帧 / 参考图分离、AI 生成），新增「镜头素材失败原因独立展示」需求。

## Impact

- 契约：`packages/shared` 的 `ShotReferenceRole` 枚举与 `VideoShotReferenceSchema` 增加角色字段；列表结构随每个镜头多张变化。
- 数据库：`video_shot_references` 表新增 `role` 列并调整唯一约束（需生成迁移）。
- 代码：server 的实体 / 迁移 / 分镜参考图服务与控制器、`clip-plan`、web 的 `ShotReferenceCell` 与 `ClipProgressTable`。