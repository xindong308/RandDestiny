# Proposal

## Why

现行模型设置是「厂商连接 + 模型目录」两层：连接持有接口地址与 API key，模型只引用连接。用户要配置一个可用模型必须先在 01 区建连接、再到 02 区建模型，同一份信息被拆成两处；切换连接预设时名称也不会跟随（即用户最初报告的“百炼连接看起来消失了”）。用户希望改成一层：每个模型自带 API 格式、请求地址、密钥与模型 ID，模型与密钥都保存在数据库里。

## What Changes

- 模型条目升级为「一条记录就是一个可用模型」：条目直接携带 API 格式、请求地址、完整 URL 开关、模型 ID、展示名与各自的 API key；移除厂商连接实体、厂商预设与模型对连接的引用。
- 模型设置接口结构改为 `{ models, defaults, version, updatedAt }`；模型条目只回传是否已配置密钥与末四位掩码，保存时密钥留空沿用、`clearApiKey` 显式清空；模型标识重复、格式与模型类型不匹配、条目缺少密钥时拒绝保存。
- 新增「拉取可用模型列表」接口：按 API 格式、请求地址与密钥向厂商拉取模型列表供下拉选择；拉取失败返回可读原因，模型 ID 仍可手动填写。
- 连通性测试改为按模型条目的格式与地址探测（OpenAI 兼容与 DashScope 兼容模式走 `/models`，DashScope 原生视频走任务接口）；密钥留空且提供模型标识时沿用该条目的已保存密钥。
- 接入层按 API 格式选择协议与端点，不再依赖厂商预设；文本、图像、视频各自使用所属条目上的地址与密钥，视频任务快照改为记录模型标识而不是连接 id。
- 数据库迁移：把已保存的「连接 + 模型」转换为新结构，模型继承所属连接的地址、密钥并按类型推断格式，用户无需重新配置；转换后 payload 不再包含 providers。
- 破坏性契约变更：模型设置接口保持 `/api/v1/model-settings`，但请求与响应结构变更。仓库内唯一调用方是自带前端，本机单用户、鉴权与外部 Agent 尚未接入，因此不新增 `/api/v2`。
- `packages/shared` 契约变更：移除 `ProviderPresetId`、`PROVIDER_PRESETS`、`ProviderConnection` 系列，新增 `ModelApiFormat`、`ModelEndpointMode`、逐模型密钥与模型列表请求/响应 schema。
- 数据库迁移：需要一次，仅转换 `app_settings.payload` 的 JSON 结构，不改表结构、不加列。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `model-settings`: 厂商连接与模型目录合并为单一模型条目；新增 API 格式、请求地址、完整 URL、逐模型密钥、模型列表拉取与按模型的连通性测试；移除厂商连接相关要求。

## Impact

- `packages/shared`：`enums/model-settings.enum.ts`、`constants/model-settings.constants.ts`、`schemas/model-settings.schema.ts` 与对应测试。
- `apps/server`：`modules/video/settings`（entity 内嵌 payload 类型、repository、service、runtime config、controller、dto）、`integrations/model-runtime.port.ts`、`model-connection.probe.ts`、agent 与 image-gen、video-gen 适配器及视频任务快照 schema、`migrations/` 新增一条 JSON 迁移。
- `apps/web`：`features/model-settings` 面板与模型列表、统一的「自定义模型」弹窗（替换新增模型弹窗）、API hooks、纯函数与测试；删除 `ProviderConnectionsCard`。
- 文档：`apps/server/src/modules/video/README.md`、`apps/server/src/integrations/README.md` 的模型设置与接口说明。
- 已保存配置由迁移保留；迁移回滚只能还原结构，不能还原原来的连接分组。
