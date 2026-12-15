# Design

## Context

当前「用哪个模型」的解析方式是**启动时一次性装配**：

- `AgentModule` 在 `useFactory` 里按 `AGENT_PROVIDER` 构造适配器，并把 `MASTRA_ENGINE` 与三个按环节覆盖的变量一次性算成 `Record<AgentCapability, MastraEngine>` 传给构造函数（见 `integrations/agent/agent.module.ts`）。
- `VideoGenModule` 同样在 `useFactory` 里把 `COMFYUI_API_URL`、`COMFYUI_VIDEO_RESOLUTION` 固化进适配器实例。
- 镜头模型是 shared 里的 `as const` 枚举 `VideoClipModel`（`happywan` / `happywan-prime`），由 `RenderVideoRequestSchema` 用 `z.enum` 校验。

约束：API 与 worker 是两个进程（`API_RUN_WORKERS=false` 时），进程内内存不共享；表结构只能通过迁移变更；外部能力必须走接入层；契约只在 `packages/shared`。

## Goals / Non-Goals

**Goals:**

- 配置可持久化、可在界面修改、保存后对后续任务生效，且逐项可回退到环境变量与内置默认。
- 适配器不再持有启动时快照，改为每次调用解析。
- 镜头模型列表可由使用者扩展，同时保持内置默认行为不变。

**Non-Goals:**

- 不做多用户、不做配置审计历史、不做配置回滚到任意历史版本。
- 不把 `AGENT_PROVIDER` / `VIDEO_GEN_PROVIDER` / `STORAGE_PROVIDER` 这类**部署形态**放进界面：它们决定依赖注入的适配器种类，误配会让服务不可用，仍由 `.env` 决定。
- 不为自定义模型实现各家私有协议，只支持 OpenAI 兼容的 `/chat/completions` 与 `/models`。
- 不改动合成与发布链路。

## Decisions

### 1. 配置存储用单行 JSONB 表，而不是键值对表

新增 `app_settings`：`id` 文本主键（固定为 `model-settings`）、`payload` jsonb、`version` 整数、`updated_at` timestamptz。

- 配置是一组强相关字段（三个环节引擎 + 自定义模型 + 镜头模型目录），整体 Zod 校验一次通过才落库，避免键值表出现「只写成功一半」的中间态。
- `version` 承担乐观锁，实现「两个标签页同时保存时后者 409」。
- 备选：键值表（读起来灵活，但整体校验与原子保存都要额外事务编排）；备选：直接写 `.env`（改文件、需重启、多进程共享文件不安全），均放弃。

### 2. 引入分层的运行时配置解析器，返回「值 + 来源」

`ModelRuntimeConfig`（放在 `modules/video/settings/`）对每一项解析为 `{ value, source: 'database' | 'env' | 'default' }`，按数据库 → 环境变量 → 默认顺序回退。业务与适配器只读它，不直接读 `ConfigService` 的模型相关字段。

界面要展示「这一项到底生效了没有」，因此解析结果必须携带来源，而不是只返回值。

### 3. 跨进程一致性：短 TTL 缓存 + 保存时本进程立即失效

API 与 worker 分进程，无法用进程内事件同步。

- 解析器带 1 秒 TTL 缓存；保存成功后本进程立刻失效缓存。
- worker 侧最坏情况晚 1 秒看到新配置；脚本、镜头、合成任务的执行时间都在分钟级，1 秒窗口不构成问题。
- 备选：Redis pub/sub 广播失效（在本机单用户场景属于过度设计）；备选：每次调用直查数据库（增加每个镜头一次查询，收益不足）。

### 4. 适配器改为「按能力分派」的组合适配器

`AgentPort` 现在承担三种能力，而自定义模型只接管脚本与分析。做法：

- 保留 `AgentPort` 接口不变。
- 新增 `CompositeAgentAdapter` 实现 `AgentPort`：`video-script` 与 `video-analysis` 在「自定义模型已启用」时走 `OpenAiCompatibleAgentAdapter`，否则走原有 mastra/mock 适配器；`product-views` 始终走原有适配器。
- 引擎选择（`agy` / `codex`）作为参数在**每次调用**时从 `ModelRuntimeConfig` 读取并传给 mastra 适配器，不再由构造函数固化。
- 备选：拆成三个端口（改动面太大，业务层三处注入点全要改）；备选：只允许全局切换模型（无法满足「各环节分别配置」）。

### 5. 镜头模型标识改为「内置常量 + 格式校验」，目录负责业务校验

自定义模型标识无法在编译期穷举，所以：

- shared 中保留 `BUILTIN_VIDEO_CLIP_MODELS`（`happywan`、`happywan-prime`）与默认值常量，`VideoClipModel` 类型改为 `string`。
- `RenderVideoRequestSchema.clipModel` 只做格式校验（`^[a-z0-9][a-z0-9-]{1,31}$`）；「标识是否在目录中」「画质是否被该模型支持」由后端在提交时校验，返回 400。
- `VideoClipEntity` 已经记录模型与画质，无需新增列；补一条「历史任务保留模型标识」的约束即可。
- 备选：保留 `z.enum` 并把自定义模型写成联合类型（不可能，配置是运行期数据）。

### 6. 连接测试用请求体里的值探测，不读已保存配置

`POST /api/v1/model-settings/test` 接收待测表单值，超时 8 秒，返回 `{ ok, latencyMs, message }`。

- 探测方式：自定义模型 → `GET {baseUrl}/models`（带 Bearer）；Mastra → `GET {baseUrl}/health`；ComfyUI → `GET {baseUrl}/queue`。
- 不写库、不改变生效配置，避免「点一次测试就把线上配置改掉」。
- URL 只允许 `http` / `https`，拒绝带用户名密码的地址；单用户本机场景下 SSRF 风险可接受，但仍禁止非 HTTP 协议。

### 7. 密钥落库但只回传掩码

API key 与 `.env` 一样以明文存放在 `app_settings.payload` 中（本机单用户，文件与数据库同级信任）。

- 读取接口返回 `hasApiKey` 与末四位，不返回明文。
- 保存时该字段留空表示沿用原值；显式清空需要单独的 `clearApiKey` 标记，避免「改模型名顺手把密钥清了」。
- 日志与错误摘要统一脱敏。

### 8. 播种只写内置默认值，环境变量在解析时回退

迁移只建表。首次读取若表为空，写入一行 `DEFAULT_MODEL_SETTINGS`（三个环节为 null 表示跟随默认，`version = 0`）。

- 不把环境变量写进库：否则 `sources` 会永远显示「数据库」，之后改 `.env` 也不再生效，与「来源 = env」「来源 = default」两个场景矛盾。
- `version > 0` 表示使用者保存过配置；升级后生效值与升级前完全一致，只是来源如实显示为 env 或 default。

## Risks / Trade-offs

- **[配置改动在 worker 侧有最长 1 秒延迟]** → 只影响短窗口内新提交的任务；界面保存后本进程已失效缓存，用户感知不到。
- **[自定义模型输出结构与本地 CLI 不一致]** → 用严格 Zod 校验并在失败时给出「输出不符合约定」的可读错误；不自动降级到其他引擎，避免静默换模型产生不可预期的成片。
- **[密钥明文入库]** → 仅限本机单用户；读取掩码、日志脱敏、前端不落盘；后续如要多用户再引入加密与密钥来自环境变量。
- **[自定义镜头模型可能不被 ComfyUI 工作流支持]** → 目录只负责「可选与校验」，真正不支持的标识会在生成时失败；因此在新增条目表单里要求填写说明，并在测试连接时提示需与实际工作流一致。
- **[配置表成为单点]** → 解析失败（JSON 损坏、校验不通过）时整体回退到环境变量，并在读取接口返回告警，不让整个服务不可用。

## Migration Plan

1. 生成迁移新增 `app_settings` 表（含 `version`、`updated_at`），人工确认没有多余的结构变更。
2. 部署后首次读取自动播种：以当前 `.env` 值写入初始配置，行为与升级前一致。
3. 前端上线新页面；旧的写死模型选项从 `video-clips.ts` 移除，改读 `meta`。
4. 回滚：删除 `app_settings` 表并把前端路由下线，后端回退到纯环境变量解析即可，无需数据迁移。

## Open Questions

无。
