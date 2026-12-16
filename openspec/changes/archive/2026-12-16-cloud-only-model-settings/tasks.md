# Tasks

## 1. 共享契约（packages/shared）

- [x] 1.1 新增 `ProviderPreset`、`ModelKind`、厂商连接与三类模型条目的 Zod schema，定义 `ModelSettings`、`UpdateModelSettingsRequest`、`ModelSettingsView`（每个连接返回独立掩码）与 `MODEL_NOT_CONFIGURED` 错误码，并移除 `AgentEngineId`、`ModelSettingSource`、共用 `apiKey`、`customModels` 与内置 `VideoClipModel` 枚举；验证 `pnpm --filter @knowframe/shared build` 通过。
- [x] 1.2 更新 `VideoStudioModelSummarySchema` 与镜头模型条目结构：移除引擎、来源与自定义模型字段，新增文本/图像/视频模型摘要、`configured` 标记、视频模型能力字段；同步调整 `packages/shared` 引用这些类型的导出；验证 `pnpm --filter @knowframe/shared typecheck` 通过。
- [x] 1.3 为模型设置 schema 补充测试：厂商连接独立密钥、模型标识唯一、默认模型类型匹配、连接引用校验、视频/图像能力字段的合法与非法样例；验证 `pnpm --filter @knowframe/shared test` 通过。

## 2. 后端模型设置与运行时解析

- [x] 2.1 重写 `model-settings.repository.ts` 与 `app-settings.entity.ts`：按新结构读取/播种/保存，逐连接保留或清空密钥，校验连接与模型引用，继续用 `version` 乐观锁并在冲突时返回 409；验证 `model-settings.repository.spec.ts` 覆盖播种、损坏回退、引用校验与版本冲突。
- [x] 2.2 重写 `model-runtime-config.service.ts`：按环节解析模型条目、连接、远端模型名与密钥，删除环境变量与内置默认回退，未配置时抛 `MODEL_NOT_CONFIGURED`；保留 1 秒缓存与 `invalidate()`；验证 `model-runtime-config.spec.ts` 覆盖四个环节、缓存、未配置错误与保存后立即生效。
- [x] 2.3 更新 `model-settings.service.ts`、`model-settings.controller.ts`、`model-settings.dto.ts` 与 `model-connection.probe.ts`：按连接测试（新密钥或沿用已保存密钥）、多连接掩码、保存校验；验证 `model-settings.service.spec.ts` 覆盖测试连接、掩码、409 与引用保护。
- [x] 2.4 更新 `model-settings.module.ts` 的注入关系，确保业务服务与接入层共享运行时配置，且接入层不反向依赖业务模块；验证 `pnpm --filter @knowframe/server typecheck` 通过。

## 3. 云端接入适配器

- [x] 3.1 重写 `integrations/agent`：保留 `AGENT_PORT` 的脚本与视频分析能力，删除 `generateProductViews`、Mastra 与组合适配器，新增按调用解析连接的 OpenAI 兼容适配器，保留确定性 mock；验证 `integrations/__test__` 中的文本适配器测试与 mock 测试通过。
- [x] 3.2 新增 `integrations/image-gen`：定义 `IMAGE_GEN_PORT`、输入输出类型、DashScope 图像适配器与 OpenAI 图像适配器，按是否有参考图/编辑意见选择生成或编辑端点，保留 mock；验证适配器测试覆盖成功、厂商错误、超时与非法响应。
- [x] 3.3 重写 `integrations/video-gen`：定义新的 `VideoGenRequest` 快照（厂商、连接、远端模型、接口版本，不含密钥），新增 DashScope 异步视频适配器（创建任务、轮询、下载、按参考图/首帧映射 media），删除 ComfyUI/HappyWan 适配器与工作流文件，保留 mock；验证适配器测试覆盖创建、轮询重试、失败、下载与响应校验。
- [x] 3.4 清理 `configs/env.config.ts` 与 `.env.example`：删除 `AGENT_PROVIDER`、`MASTRA_*`、`VIDEO_GEN_PROVIDER`、`COMFYUI_*`，保留或改名为厂商中立的超时、轮询与大小限制变量；验证 `pnpm --filter @knowframe/server typecheck` 与配置校验测试通过。

## 4. 业务模块接入与能力校验

- [x] 4.1 调整 `video/views/product-view-job.service.ts` 与相关服务：改注入 `IMAGE_GEN_PORT`，在提交前校验默认图像模型、连接密钥、参考图与编辑能力，未配置时返回 `MODEL_NOT_CONFIGURED`；验证 `video-product-views` 相关测试覆盖成功、未配置、缺少密钥与能力不足。
- [x] 4.2 调整 `video/clips`：按视频模型能力校验画质、最大时长、首帧、声音与参考图数量，实现参考图固定优先级收敛，更新请求快照与 `describeVideoGenRequest` 对旧 `comfyui` 快照的兼容读取；验证 `video-clips` 测试覆盖各能力失败、参考图裁剪与历史快照展示。
- [x] 4.3 调整 `video/studio`：`VideoGenerationService.meta()` 与 `ModelRuntimeConfig.summary()` 输出新的模型摘要与 `configured` 标记，渲染页只从视频模型目录生成选项；验证 `video-generation.service.spec.ts` 与前端契约类型检查通过。

## 5. 数据库迁移

- [x] 5.1 手写 TypeORM 数据迁移：把 `app_settings` 中 `id = model-settings` 的 payload 重写为空连接、空模型与新默认值结构，删除旧密钥与引擎字段；把未完成的 `comfyui` 镜头记录标记为失败；验证迁移在测试数据库上执行成功且重复执行不破坏数据。
- [x] 5.2 人工检查迁移 SQL 的外键、默认值、状态条件与回滚说明，确认 `synchronize` 仍为关闭；验证 `pnpm --filter @knowframe/server migration:show` 显示该迁移且代码评审记录检查结论。

## 6. 前端模型设置与生成页

- [x] 6.1 重写 `features/model-settings` 的表单状态与纯函数：厂商连接增删改、逐连接密钥留空/清空语义、三类模型条目、默认模型与默认画质、保存前校验；验证 `model-settings-form.test.ts` 覆盖连接引用、密钥语义、类型匹配与能力字段。
- [x] 6.2 重写设置页组件：`ProviderConnectionsCard`、`ModelCatalogCard` 与新增模型弹窗、`ModelDefaultsCard`，删除引擎选择、共用密钥与内置镜头模型卡片；验证页面可新增连接与模型、测试连接、显示未配置状态。
- [x] 6.3 更新 `features/video-studio`：模型摘要展示、镜头模型选项只来自视频模型、目录为空时的空状态与错误提示；验证 `video-clips.test.ts` 与 `generation-status.test.ts` 通过。

## 7. 文档与配置

- [x] 7.1 更新根 `README.md`、`apps/server/src/modules/video/README.md` 与 `apps/server/src/integrations/README.md`：说明云端厂商连接、独立密钥、三类模型、DashScope 视频与未配置时的行为；验证文档中的命令与接口路径与实际一致。
- [x] 7.2 更新 `apps/server/.env.example`：删除本机引擎与 ComfyUI 变量，加入厂商中立的超时/轮询/大小限制说明；验证启动时缺少模型配置不会阻止应用启动，只在实际调用时返回可读错误。

## 8. 整体验证

- [x] 8.1 跑通 `pnpm lint / typecheck / test / build`，确认所有测试通过且没有遗留引用旧引擎、旧共用密钥或内置 HappyWan 的代码。

## Workflow follow-up

- 按项目评审要求完成代码评审后归档本变更。
- 归档前执行 `openspec validate --specs`，并把最终规格同步到 README 与模块文档。
