# Design

## Context

分镜参考图目前是「每个镜头一张、首帧与参考图合一」，实体用 `[generationId, shotIndex]` 唯一约束，前端用单图单元格展示。镜头素材表的素材状态与失败原因挤在同一列。见 `proposal.md`。

## Goals / Non-Goals

**Goals:**
- 每个镜头的首帧与参考图分开、合计最多 3 张，都能上传或 AI 生成。
- 素材失败原因独立成列，表格列垂直居中、行高加大。

**Non-Goals:**
- 不改变任务级「首帧图 + 参考图」面板（`ReferenceImagesPanel`）的既有语义。
- 不改变整段一次生成「不提供分镜级参考图」的约束。

## Decisions

### 1. 分镜参考图新增 `role`，每个镜头合计最多 3 张

- `ShotReferenceRole` = `first_frame`（首帧，每镜头最多 1 张）/ `reference`（参考图，每镜头若干）。
- `video_shot_references` 增加 `role` 列；去掉 `[generationId, shotIndex]` 唯一约束，改为普通索引；「首帧最多 1 张、总数最多 3 张」由服务层在写入前校验（避免依赖数据库 partial unique）。
- 存储 key 由 `<shotIndex>/reference.<ext>` 调整为 `<shotIndex>/<role>/<id>.<ext>`，保证多张不冲突。

### 2. 上传 / AI 生成都指定 role

- 上传接口与 AI 生成接口都新增 `role` 参数；服务端在写入前校验该镜头当前 `role=first_frame` 的数量 ≤ 1、总条数 ≤ 3，超限返回可读错误。
- AI 生成按 `role` 微调提示词：首帧要求「开头画面与该图一致」，参考图要求「提供画面细节与场景参考」，其余输入（分镜 `visual + caption`、出场角色设定图、上一分镜已生成图、`videoPrompt`）不变。

### 3. clip-plan 按 role 分流

- `succeeded` 的分镜参考图按 role 拆为 `firstFrame`（该镜头的 `role=first_frame`）与 `references`（`role=reference`，按创建时间正序）；有分镜首帧时作为该段首帧，分镜参考图作为该段补充参考图（与任务级参考图合并、仍受视频模型参考图上限约束）。

### 4. 前端展示

- `ShotReferenceCell` 改为多图：首帧单个槽位、参考图多个槽位，合计最多 3；上传入口为「十字虚线上传框」（Ant Design Upload，`type="dashed"` + 加号图标）。
- `ClipProgressTable` 增加「失败原因」独立列，`align: 'center'` 让内容垂直居中，`rowClassName`/`size` 或自定义样式加大行高。

## Risks / Trade-offs

- [多张分镜参考图会让 `clip-plan` 参考图数量更易触发视频模型上限] → 复用现有「按上限收敛」逻辑，超限时丢弃多余参考图并仅在提示词描述实际发送的图。
- [「首帧最多 1 张」靠服务层校验而非数据库约束] → 单用户本机使用、写入前有校验，可接受；必要时后续再补 partial unique 索引。

## Migration Plan

- 新增迁移：`video_shot_references` 加 `role` 列 + 调整索引；存量「合一」数据按 `role = reference` 迁移（或 `first_frame`，按渲染时是否作首帧回填）。
- 无回滚脚本，迁移可逆性依赖手动 SQL。