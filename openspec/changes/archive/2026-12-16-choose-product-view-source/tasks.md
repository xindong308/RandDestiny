# Tasks

## 1. 取消脚本后的自动生成

- [x] 1.1 移除 `video-studio-job.service.ts` 中脚本成功后的 `startInitialQuietly()` 调用，并删除 `product-view.service` 中仅供自动触发使用的 `startInitial*` 与未配置模型写失败记录的分支；验证 `video-studio.processor.spec.ts` 与 `product-view.service.spec.ts` 更新后通过
- [x] 1.2 补充用例：脚本成功后不投递设定图任务、不写任何设定图记录；未配置图像模型时脚本仍成功且无失败记录

## 2. 生成只补缺图角色

- [x] 2.1 `ProductViewService.generate()` 跳过已有可用选用的角色（含上传），全部就绪时返回 400 可读提示；逐角色重画请求只影响指定角色；验证 `product-view.service.spec.ts` 覆盖三种情况
- [x] 2.2 上传与生成进行中均返回 409，上传错误文案改为「本轮设定图正在生成，请稍后再上传」；验证 `product-view.service.spec.ts` 覆盖生成中上传与生成中重复生成

## 3. 前端角色设定图入口

- [x] 3.1 `ProductViewsPanel` 支持空状态：为每个角色渲染卡片，提供「上传」与「生成」两个入口，并保留「生成全部缺图角色」；生成中禁用相关按钮并展示进度；验证 `pnpm --filter @knowframe/web typecheck` 通过
- [x] 3.2 `product-views.ts` 的确认可用性与提示补充「还缺 N 个角色的设定图」，逐角色重画按钮与文案；验证 `product-views.test.ts` 覆盖缺图、全部有图、生成中三种状态

## 4. 文档

- [x] 4.1 更新 `apps/server/src/modules/video/README.md` 与根 `README.md` 的角色设定图流程：脚本后不再自动生图、逐角色上传或生成、生成中禁止上传；验证文档描述与接口行为一致

## 5. 全量校验

- [x] 5.1 在仓库根目录依次运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，确认全部通过且无新增跳过用例

## Workflow follow-up

- 评审通过后归档本变更。
