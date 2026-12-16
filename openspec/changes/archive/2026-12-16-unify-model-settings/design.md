# Design

## Context

现状（见 proposal.md 的 Motivation）由 `apps/server/src/modules/video/settings` 承担：`app_settings` 单行 JSONB 的 payload 为 `{ providers, models, defaults }`，密钥按连接 id 存在 `providers[].apiKey`；`ModelRuntimeConfig` 把模型解析成「连接 + 模型」再交给适配器；适配器用 `presetId` 判断走哪套端点（见 `integrations/agent/adapters/openai-compatible.adapter.ts`、`image-gen/adapters/cloud-image.adapter.ts`、`video-gen/adapters/dashscope-video.adapter.ts`）；视频任务快照 `video-gen.port.ts` 记录 `providerId` 以便轮询时重新取密钥。前端 `features/model-settings` 分为 01 厂商连接与 02 模型目录两个分区。

本次把两层合并为一层，同时保持「模型标识用于任务记录」这一历史约束不变。

## Goals / Non-Goals

**Goals:**

- 一个模型条目即可独立调用：类型、API 格式、请求地址、完整 URL 开关、模型 ID、展示名、密钥、能力字段。
- 存储与运行时都按模型条目解析，适配器只按 API 格式决定协议，不再认识「厂商预设」。
- 已有配置无损迁移，用户升级后不需要重新填密钥。
- 前端一个统一弹窗完成新增/编辑，支持拉取模型列表，失败可手填。

**Non-Goals:**

- 不新增 `/api/v2`，模型设置接口保持 `/api/v1/model-settings`，仅更换结构（理由见 proposal）。
- 不保留「同一厂商多个连接共用密钥」的便利：每个模型各存一份密钥，不做密钥复用或引用。
- 不改动画质、时长、参考图、首帧、原生声音等能力字段的语义与校验。
- 不支持厂商账号级凭据管理、额度查询或并发限流。

## Decisions

1. **条目字段：新增 `apiFormat`、`endpoint`、`endpointMode`，密钥按模型 id 存**
   - `ModelCatalogEntry` 增加 `apiFormat: ModelApiFormat`、`endpoint: string`、`endpointMode: 'full' | 'base'`；`providerId` 删除。
   - 密钥存 `payload.models[].apiKey`，与条目同生命周期；对外视图给 `hasApiKey` 与 `apiKeyMasked`。
   - 备选：把密钥单独存一张表。当前是单行 JSONB 配置，拆表会引入迁移与事务成本，收益不明显。

2. **保留「模型标识」与「模型 ID」两个字段**
   - 模型 ID 是厂商侧远端名（`gpt-4.1-mini`、`wan2.7-r2v`），含点号，不满足任务记录使用的 `VideoClipModelIdSchema`；因此条目仍保留 kebab-case 的模型标识，弹窗在高级配置中提供，默认由模型 ID 归一化生成（小写、非字母数字转 `-`）。
   - 备选：放宽历史记录的模型标识格式。会改变已存任务与素材的展示语义，且标识仍需跨格式唯一，收益低。

3. **API 格式是唯一的协议维度**
   - `ModelApiFormat`：`openai-chat-completions`（文本）、`openai-images`（图像）、`dashscope-image`（图像）、`dashscope-video`（视频）；每个格式声明允许的 `kind`，保存与前端选择都按 `kind` 过滤。
   - 适配器：文本适配器只接受 `openai-chat-completions`；图像适配器按 `openai-images | dashscope-image` 分派；视频适配器只接受 `dashscope-video`。无法匹配时抛可读错误，不再按预设猜测。

4. **端点推导集中在接入层的一个纯函数**
   - `endpointMode === 'full'`：原样使用 `endpoint` 发起请求。
   - `endpointMode === 'base'`：按格式拼接标准路径（`/chat/completions`、`/images/generations`、`/images/edits`、DashScope 原生 `services/aigc/...` 路径）。
   - 轮询需要厂商根地址时，从已知后缀反推（去掉 `/chat/completions`、`/images/generations`、DashScope 任务路径），与现有 `dashscopeRoot` 思路一致。
   - 备选：在条目上再存一个根地址字段。与「一个地址 + 一次开关」的交互相悖，且冗余易不一致。

5. **拉取模型列表用 POST，不进入 v1 路径变更**
   - 新增 `POST /api/v1/model-settings/available-models`，请求 `{ apiFormat, endpoint, endpointMode, apiKey?, modelId? }`，响应 `{ models: string[], message: string }`。
   - OpenAI 系：`GET {base}/models` 取 `data[].id`；DashScope 系：`GET {root}/compatible-mode/v1/models`（同一账号密钥可列出百炼模型）。
   - 失败不抛错，返回空列表与可读原因，前端保留手填输入。
   - 备选：GET + 查询参数。密钥会进入 URL 与日志，排除。

6. **连通性测试复用端点推导**
   - 请求体改为 `{ apiFormat, endpoint, endpointMode, apiKey?, modelId? }`；OpenAI 系探 `/models`，DashScope 视频探任务查询接口（保持现有 404 视为可访问的判定）；`modelId` 用于复用已保存密钥。
   - 与拉取列表共用「解析请求地址」的函数，避免两处规则漂移。

7. **视频任务快照从 `providerId` 改为 `modelId`**
   - 快照保存 `modelId`、`apiFormat`、`endpoint`、`endpointMode`；轮询时通过 `MODEL_RUNTIME` 按 `modelId` 取当前密钥，取不到则把素材标记失败并提示重新配置。
   - 旧快照（含 `providerId`）在队列里的任务会失败；本机单用户、任务分钟级，删除重建即可，需在迁移说明中提示。

8. **迁移直接改写 JSONB payload**
   - 新增一条 TypeORM 迁移：读 `app_settings` 中 `id = 'model-settings'` 的行，按模型类型与所属连接推断 `apiFormat`，`endpoint = baseUrl`、`endpointMode = 'base'`、`apiKey = 连接密钥`，删除 `providers`。
   - 引用缺失连接的模型丢弃并清空指向它的默认模型；丢弃数量写日志。
   - down 只还原结构（`providers: []` 与去掉端点字段的旧模型形状），不还原连接分组，迁移注释中说明有损。

9. **前端改为「模型列表 + 默认模型」两段，统一弹窗**
   - 删除 `ProviderConnectionsCard`；`ModelCatalogCard` 展示类型、展示名、模型 ID、API 格式、请求地址、密钥状态与操作（编辑/删除/测试/拉取）。
   - `AddModelModal` 改为「自定义模型」：模型类型 → API 格式（按类型过滤）→ 请求地址（完整 URL 开关、默认开）→ API 密钥（留空沿用）→ 模型 ID（下拉 + 拉取按钮 + 手填）→ 展示名 → 高级配置（模型标识、图像/视频能力字段）→ 底部提示「连通性测试会发起一次真实请求，会消耗少量模型 Token」。
   - 校验仍集中在 `model-settings-form.ts` 的纯函数，复用 shared schema 的模型标识与端点校验。

## Risks / Trade-offs

- [队列中的旧视频任务快照含 `providerId`] → 轮询失败并给出「模型配置已变更，请重新生成镜头」的提示；本机单用户可接受。
- [迁移丢弃引用缺失连接的模型] → 迁移日志输出丢弃的模型标识与清空后的默认模型，用户可在设置页补配。
- [每模型一份密钥，同厂商多模型要重复填写] → 弹窗提供「沿用已保存条目的密钥」提示；不做复制按钮，避免新增跨条目引用。
- [DashScope 系依赖兼容模式接口拉列表，个别账号不可用] → 拉取失败返回原因并允许手填，不影响保存与调用。
- [完整 URL 开关会让端点拼接规则分散在用户输入里] → 端点推导集中在单一纯函数，并有针对 full/base 两种模式的适配器测试。

## Migration Plan

1. 先更新 `packages/shared`（枚举、常量、schema），再改后端存储与接入层，最后改前端，保证每一步类型检查可过。
2. 后端变更完成后生成并人工检查迁移，确认只处理 `app_settings.payload`，不改表结构；本地库跑一次迁移并用旧配置校验模型仍可用。
3. 前端发版与后端同批；旧页面在部署窗口内读取新结构会因 schema 变更失败，本机单用户接受。
4. 回滚：代码回滚后模型设置接口结构回到两层，需要恢复迁移前的数据库备份；迁移 down 仅用于结构回退。
