# Design

## Context

现状见 [proposal.md](./proposal.md)。与本设计直接相关的实现约束：

- 模型设置保存在 `app_settings` 单行 JSONB 中（`id = model-settings`），`version` 承担乐观锁；当前结构是 `defaultEngine / engines / customModels / apiKey / clipModels`。
- `ModelRuntimeConfig` 按「数据库 → 环境变量 → 内置默认值」解析，业务层与适配器都读它；`AgentModule` 按 `AGENT_PROVIDER` 选择 mock 或 Mastra（本机 CLI），`VideoGenModule` 按 `VIDEO_GEN_PROVIDER` 选择 mock 或本机 ComfyUI。
- 角色设定图由 `AgentPort.generateProductViews` 生成，实际落到本机 CLI 的生图工具；镜头生成的请求快照记录 ComfyUI 工作流版本。
- 单用户本机运行、接口免鉴权；项目规范要求每个外部能力保留确定性 mock 适配器用于测试，且数据库只通过迁移变更。

## Goals / Non-Goals

**Goals:**

- 用一份可版本化的模型设置描述「厂商连接 + 独立密钥 + 三类模型目录 + 各环节默认模型」。
- 文本、图像、视频三类模型都只走云端，未配置时明确失败，不静默回退。
- 每次调用按当前设置解析模型与连接，界面保存后立即生效。
- 用能力声明把厂商差异（画质、时长、参考图数量、首帧、声音、编辑）收敛为可校验的契约。
- 保留 mock 适配器作为测试替身，但不再作为生产回退。

**Non-Goals:**

- 不做多租户、团队共享连接或按用户隔离密钥。
- 不支持本机 CLI、本机 ComfyUI 或任何本地模型推理。
- 不在本次接入 DashScope 之外的视频厂商；后续厂商以新增协议适配器与预设的方式扩展。
- 不实现自动发现厂商模型能力；能力由用户在新增模型时声明。
- 不改变 reviewer、storage、video-download 等与模型无关的接入能力。
- 不实现 API key 的数据库加密（仍沿用单用户本机 JSONB 存储）；读取与日志脱敏是本次底线。

## Decisions

### 1. 单行 JSONB 保存聚合配置，模型与连接用强类型 Zod schema

`ModelSettings` 改为：

```ts
interface ModelSettings {
  providers: ProviderConnection[] // 厂商连接：预设、接口根地址、服务端密钥
  models: ModelCatalogEntry[] // 文本 / 图像 / 视频模型条目
  defaults: {
    scriptModelId: string | null
    analysisModelId: string | null
    productViewModelId: string | null
    clipModelId: string | null
    clipResolution: VideoClipResolution
  }
}
```

- `ProviderConnection` 只对外暴露 `id / presetId / label / baseUrl / hasApiKey / apiKeyMasked`；API key 只存在于服务端 payload 中。
- `ModelCatalogEntry` 用判别联合：
  - `kind: 'llm'`：`providerId`、`id`（任务可见 slug）、`label`、`model`（远端模型名）。
  - `kind: 'image'`：额外 `supportsReferenceImages`、`supportsEdit`、`editModel`（编辑时使用的远端模型名，可为空）。
  - `kind: 'video'`：额外 `resolutions`、`maxDurationSec`、`maxReferenceImages`、`supportsFirstFrame`、`supportsAudio`。
- `UpdateModelSettingsRequest` 的 `providers` 携带可选 `apiKey` 与 `clearApiKey`：留空沿用该连接原值，显式清空才删除；保存时校验「被模型引用的连接必须有密钥」「被默认值引用的模型必须存在且类型匹配」「被模型引用的连接不能删除」。
- 继续使用 `version` 乐观锁，版本不一致返回 409。

替代方案是拆成 `model_providers`、`model_entries` 两张表。当前配置量很小、没有按字段查询的需求，单行 JSONB 加 Zod 校验可以保持事务简单与迁移成本低；拆表会引入新的外键与迁移复杂度，收益不足。

### 2. 厂商预设只描述协议与默认地址，协议适配器按模型类型选择

`packages/shared` 新增 `ProviderPreset` 与 `ModelKind`：

| 预设 | 文本 | 图像 | 视频 | 协议 |
| --- | --- | --- | --- | --- |
| `openai` | 是 | 是 | 否 | OpenAI Chat + OpenAI Images |
| `deepseek` | 是 | 否 | 否 | OpenAI Chat |
| `dashscope` | 是 | 是 | 是 | OpenAI Chat（兼容模式）+ DashScope 原生图像/视频 |
| `volcengine-ark` | 是 | 否 | 否 | OpenAI Chat |
| `zhipu` | 是 | 否 | 否 | OpenAI Chat |
| `moonshot` | 是 | 否 | 否 | OpenAI Chat |
| `custom` | 是 | 否 | 否 | OpenAI Chat，用户填写完整 `baseUrl` |

- 连接保存厂商根地址；预设负责把根地址解析成对应协议端点（例如 DashScope 的兼容模式与原生 `/api/v1`）。`custom` 预设把用户填写的地址当作 OpenAI 兼容基址。
- 密钥按连接保存，同一厂商可以建多个连接；连接之间不共享密钥。
- 厂商预设是共享常量，新增厂商不需要改设置 schema，只需新增预设与协议适配器。

替代方案是每个厂商一个专用 schema/适配器。它能力最完整，但本次只需要 OpenAI 兼容文本、OpenAI 图像与 DashScope 图像/视频三种协议，预设 + 协议适配器能覆盖目标，且扩展成本低。

### 3. 三类外部能力拆成三个端口

| 端口 | 职责 | 适配器 |
| --- | --- | --- |
| `AGENT_PORT` | 脚本生成、视频分析（结构化 JSON） | `OpenAiCompatibleAgentAdapter`、`MockAgentAdapter` |
| `IMAGE_GEN_PORT` | 角色三视图生成与按修改意见编辑 | `DashScopeImageAdapter`、`OpenAiImageAdapter`、`MockImageGenAdapter` |
| `VIDEO_GEN_PORT` | 镜头视频的提交、轮询、结果下载 | `DashScopeVideoAdapter`、`MockVideoGenAdapter` |

- `AgentPort` 删除 `generateProductViews`；`ProductViewJobService` 改注入 `IMAGE_GEN_PORT`。端口入参仍是项目自有类型（`ImageAsset`、描述、上一版图片、修改意见），不暴露厂商类型。
- 文本适配器每次调用通过运行时配置解析 `{ baseUrl, apiKey, model }`；图像适配器按「有无参考图/是否编辑」选择生成或编辑端点；视频适配器把 `references` 映射为 DashScope `reference_image`，把 `firstFrame` 映射为 `first_frame`。
- 所有适配器保留：超时、外部错误转换为 `IntegrationError`（标明可重试）、外部响应 Zod 校验。DashScope 视频创建任务后只轮询，不因轮询失败重复提交。
- mock 适配器只用于单元测试与显式注入；生产模块不再按环境变量回退 mock。

替代方案是继续把所有生成塞进 `AgentPort`。这样会让文本与图像/视频的生命周期、超时与错误语义混在一起，也让角色设定图继续隐式依赖 Agent 引擎；拆分后每类模型的配置与失败边界更清晰。

### 4. 运行时配置不再有环境变量回退

`ModelRuntimeConfig` 保留 1 秒 TTL 缓存与 `invalidate()`，但解析逻辑改为：

- `resolveModel(capability | modelId)`：从当前记录中找模型条目、连接与密钥，返回 `{ model, remoteModel, baseUrl, apiKey, providerId }`。
- 找不到模型、连接缺密钥、默认值未配置时抛出 `BusinessException(ErrorCode.MODEL_NOT_CONFIGURED)`，消息包含「到模型设置中配置哪个环节」。
- `summary()` 返回各环节实际选择的模型摘要与 `configured` 布尔值，不再返回 `defaultEngine / effectiveEngines / engineOptions / customModel / sources`。
- 新增 `MODEL_NOT_CONFIGURED` 错误码到 `packages/shared`；能力不匹配继续用 `VALIDATION_FAILED`。

替代方案是保留环境变量作为最后回退。它会重新引入「看起来有模型但其实没配置」的问题，与本次目标冲突；环境变量只保留超时、轮询间隔、大小限制等运行参数。

### 5. 镜头生成的能力校验在提交前完成

`VideoClipService.assertClipSpec` 改为按视频模型条目的能力校验：

1. 模型必须存在且绑定连接有密钥。
2. `resolution` 必须在 `resolutions` 中。
3. `durationSec` 不超过 `maxDurationSec` 与 45 秒绝对上限。
4. 首帧引导要求 `supportsFirstFrame`。
5. `audio === true` 要求 `supportsAudio`。
6. 参考图数量按 `maxReferenceImages` 收敛：保留顺序为「首帧 → 出场角色设定图 → 补充参考图」；提示词只描述实际保留的图片。模型声明 0 张参考图但请求需要参考图时直接拒绝。

`VideoGenRequest` 快照改为 `{ provider, providerId, endpoint, remoteModel, apiVersion, model, resolution, durationSec, description, audio, firstFrame?, references? }`，不含 API key；`inputHash` 覆盖这些字段。删除 `workflowVersion` 与 `compatibleVideoGenRequests`。

替代方案是把超限参考图直接全部发送让厂商报错。这样错误发生在付费提交后，且不同厂商错误不可读；提交前收敛与校验更安全。

### 6. 前端按「连接 / 模型 / 默认值」三段组织

`features/model-settings` 改为三个卡片：

- `ProviderConnectionsCard`：连接列表、预设选择、接口地址、独立密钥（留空沿用、显式清空）、连通性测试、删除保护提示。
- `ModelCatalogCard` + `AddModelModal`：按类型新增/删除模型；视频模型编辑画质、最大时长、参考图数量、首帧、声音；图像模型编辑参考图、编辑能力与编辑模型名。
- `ModelDefaultsCard`：四个环节的默认模型与默认画质；未配置环节显示「未配置」与引导。

生成页 `VideoStudioMeta.models` 改为：

```ts
{
  scriptModel: ModelBrief | null
  analysisModel: ModelBrief | null
  productViewModel: ModelBrief | null
  clipModels: VideoModelBrief[]
  defaultClipModel: string | null
  defaultClipResolution: VideoClipResolution
  configured: { script: boolean; analysis: boolean; productViews: boolean; clips: boolean }
}
```

`video-clips.ts` 继续只从 `clipModels` 生成选项；目录为空时不提供选项并提示先配置。旧的 `defaultEngine / effectiveEngines / engineOptions / customModel / sources` 全部删除。

### 7. 数据迁移与历史数据兼容

手写 TypeORM 迁移（`app_settings` 无结构变更，属于数据迁移）：

1. 将 `id = model-settings` 的 `payload` 重写为新结构：空 `providers`、空 `models`、`defaults` 全部为 `null`（`clipResolution` 保留 `720P`），删除旧 `apiKey / defaultEngine / engines / customModels / clipModels`；保留 `version` 与 `updated_at`。
2. 将 `video_clips` 中 `request->>'provider' = 'comfyui'` 且状态为 `pending / submitting / running / unknown` 的记录标记为 `failed`，错误写「已切换到云端模型，旧的本机生成任务不再恢复」；已成功的素材保持可读。
3. 已完成的历史素材继续按原模型标识展示；读取代码容忍旧的 `comfyui` 快照与缺失模型标识，不把它们映射到任何新模型。

回滚需要恢复迁移前的数据库备份；这是破坏性配置迁移，无法自动还原用户旧密钥与新结构之间的对应关系。

## Risks / Trade-offs

- [厂商 API 版本或字段变化] → 预设与适配器集中管理端点；响应 Zod 校验；错误转换为 `IntegrationError`，可单独更新适配器而不改业务层。
- [用户声明的模型能力与厂商实际不一致] → 提交前按声明校验，运行中仍可能收到厂商错误；错误信息保留厂商状态码与摘要，便于修正能力声明。
- [参考图收敛导致部分角色未被参考] → 固定优先级并在提示词中只描述实际发送的图片；目录页提示模型上限，用户可减少角色或改用支持更多参考图的模型。
- [DashScope 视频不生成原生声音] → 视频模型声明 `supportsAudio=false`；开启声音时返回可读错误，用户可关闭声音或改选模型。
- [删除 mock 默认回退后本地离线运行不可用] → 明确这是本次目标；单元测试仍使用 mock 适配器，开发环境需要配置至少一个云端连接。
- [API key 仍以明文存在 JSONB] → 单用户本机场景接受该风险；保证读取接口、日志、请求快照与前端产物不出现明文，后续可加数据库加密。
- [旧配置与旧任务] → 迁移清空模型配置并终止未完成的本机生成；历史成功素材保留，页面明确提示需要重新配置。

## Migration Plan

1. 更新 `packages/shared` 并构建，确保前后端契约一致。
2. 生成/手写迁移并人工检查：重写模型设置 payload、终止未完成的本机镜头任务。
3. 部署后端与 worker，删除旧的 `AGENT_PROVIDER / MASTRA_* / VIDEO_GEN_PROVIDER / COMFYUI_*` 配置。
4. 前端上线后首次进入模型设置页显示空状态引导：新增厂商连接 → 新增模型 → 选择各环节默认模型。
5. 用至少一个厂商连接跑通脚本、分析、角色设定图与镜头生成四条链路，再清理旧环境变量与文档。
