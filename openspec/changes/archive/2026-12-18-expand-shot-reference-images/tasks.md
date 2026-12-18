# Tasks

## 1. shared：分镜参考图 role 与多张结构

- [x] 1.1 在 `packages/shared/src/enums/shot-reference.enum.ts` 新增 `ShotReferenceRole`（`first_frame` / `reference`），`VideoShotReferenceSchema` 增加 `role` 字段，并在枚举 / schema 索引透出。验证：`pnpm --filter @knowframe/shared typecheck` 通过。
- [x] 1.2 更新 shared 测试，覆盖 `ShotReferenceRole` 与带 `role` 的分镜参考图 schema。验证：`pnpm --filter @knowframe/shared test` 通过。

## 2. server：实体迁移、服务与 clip-plan

- [x] 2.1 在 `apps/server/src/modules/video/entities/video-shot-reference.entity.ts` 增加 `role` 列，并把唯一索引从 `[generationId, shotIndex]` 改为普通索引。
- [x] 2.2 生成迁移：`video_shot_references` 加 `role` 列、调整索引，存量「合一」数据按 `role = reference` 回填；人工检查外键与默认值。
- [x] 2.3 更新 `shot-reference.controller.ts` / `shot-reference.service.ts`：上传与 AI 生成接收 `role`，写入前校验首帧 ≤ 1、每镜头总数 ≤ 3，存储 key 含 `role`。
- [x] 2.4 更新 `shot-reference-job.service.ts` 按 `role` 调整生成提示词并写回。
- [x] 2.5 更新 `clips/clip-plan.ts`：分镜首帧作为该段首帧，分镜参考图作为该段补充参考图（仍受视频模型参考图上限收敛）。
- [x] 2.6 更新 server 测试，覆盖多张、role 分流、超限拒绝与 clip-plan 集成。

## 3. web：多图单元格与表格展示

- [x] 3.1 `apps/web/src/features/video-studio/components/ShotReferenceCell.tsx` 改为多图：首帧 1 张 + 参考图若干，合计最多 3；上传入口改为「十字虚线方框」，AI 生成支持首帧与参考图。
- [x] 3.2 `apps/web/src/features/video-studio/components/ClipProgressTable.tsx` 增加「失败原因」独立列，状态列只显示状态，列垂直居中、行高加大。
- [x] 3.3 更新 web 测试，覆盖分镜参考图多张 / role 相关纯函数。验证：`pnpm --filter @knowframe/web test -- shot-reference video-clips` 通过。

## 4. 文档与全量校验

- [x] 4.1 更新 `apps/server/src/modules/video/README.md` 与根 README（分镜参考图 role、存储 key、接口）。
- [x] 4.2 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。