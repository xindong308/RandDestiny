# Tasks

## 1. 共享契约

- [x] 1.1 在 `packages/shared` 新增 `ModelApiFormat`（OpenAI Chat Completions、OpenAI Images、DashScope 原生图像、DashScope 异步视频）与 `ModelEndpointMode`（full/base），格式常量声明允许的模型类型、标准路径与默认地址；移除 `ProviderPresetId`、`PROVIDER_PRESETS` 与 `ProviderConnection` 系列；验证 `pnpm --filter @knowframe/shared typecheck` 通过
- [x] 1.2 重写模型设置 schema：模型条目增加 `apiFormat`、`endpoint`、`endpointMode` 并删除 `providerId`，保存请求支持逐模型 `apiKey`/`clearApiKey`，视图只给 `hasApiKey` 与 `apiKeyMasked`，新增模型列表请求与响应 schema；验证 `pnpm --filter @knowframe/shared test` 覆盖合法样例、格式与类型不匹配、标识重复、缺密钥与掩码规则

## 2. 后端存储与运行时

- [x] 2.1 更新 `app-settings.entity.ts` 的内嵌 payload 类型与 `model-settings.repository.ts`：按模型保存与读取密钥、按新结构校验、旧结构回退空配置；验证 `pnpm --filter @knowframe/server test -- model-settings.repository.spec.ts` 通过
- [x] 2.2 更新 `model-settings.service.ts`、controller 与 DTO：逐模型密钥合并与掩码、条目缺密钥返回 400、版本冲突返回 409、连通性测试按格式探测；验证 `pnpm --filter @knowframe/server test -- model-settings.service.spec.ts` 通过
- [x] 2.3 更新 `ModelRuntimeConfig` 与 `model-runtime.port.ts`：按模型解析 `apiFormat`/`endpoint`/`endpointMode`/密钥，移除 `currentProvider`，视频任务快照由 `providerId` 改为 `modelId` 并在轮询时按模型取密钥；验证 `model-runtime-config.spec.ts` 与 `video-clips.spec.ts` 通过

## 3. 接入层按格式调用

- [x] 3.1 新增端点推导纯函数（full 原样使用、base 按格式拼标准路径），让文本、图像、视频适配器按 `apiFormat` 选择协议并对格式与类型不匹配抛可读错误；验证 `openai-compatible.adapter.spec.ts`、`cloud-image.adapter.spec.ts`、`dashscope-video.adapter.spec.ts` 覆盖 full/base 与不匹配用例并运行通过
- [x] 3.2 更新连通性探测并新增可用模型列表探测（OpenAI 系 `GET {base}/models`、DashScope 系走兼容模式 `/models`），失败返回空列表与可读原因；验证 `model-connection.probe.spec.ts` 与新增的模型列表测试通过

## 4. 数据库迁移

- [x] 4.1 生成迁移把 `app_settings.payload` 的 `providers + models` 转成逐模型条目（按类型与连接推断 `apiFormat`、继承地址与密钥、删除 providers、丢弃引用缺失连接的模型并清空指向它的默认模型），人工检查只改 JSON payload、down 可结构回退，并记录丢弃数量；验证本地跑迁移后旧配置的模型仍可直接用于镜头生成

## 5. 前端统一弹窗

- [x] 5.1 重写 `model-settings-form.ts` 纯函数：视图转换、保存请求、格式按模型类型过滤、模型 ID 到模型标识的归一化、保存前校验（标识格式与唯一、格式与类型匹配、地址、缺密钥、默认模型类型与画质），删除 providers 相关逻辑；验证 `model-settings-form.test.ts` 覆盖以上规则并通过
- [x] 5.2 用「自定义模型」弹窗替换 `AddModelModal`（模型类型 → API 格式 → 请求地址与完整 URL 开关 → API 密钥 → 模型 ID 下拉与拉取按钮 → 展示名 → 高级配置中的模型标识与能力字段 → 底部 Token 消耗提示），改造模型列表卡片为「展示名 / 模型 ID / 格式 / 地址 / 密钥状态 / 操作」，删除 `ProviderConnectionsCard`；验证 `pnpm --filter @knowframe/web typecheck` 通过
- [x] 5.3 更新模型设置 API hooks：保存与测试请求改用新结构，新增拉取可用模型列表的请求与 hook，错误统一走 `ApiError`；验证前端测试覆盖请求解包与拉取失败兜底

## 6. 文档

- [x] 6.1 同步 `apps/server/src/modules/video/README.md` 与 `apps/server/src/integrations/README.md`：模型设置接口新结构、逐模型密钥、API 格式与端点推导、可用模型列表接口；验证文档中的路径与实现一致

## 7. 全量校验

- [x] 7.1 在仓库根目录依次运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，确认全部通过且无新增跳过用例

## Workflow follow-up

- 评审通过后归档本变更。
