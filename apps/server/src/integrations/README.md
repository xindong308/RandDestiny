# integrations — 外部能力接入层

所有外部能力都以“接口（port）+ 适配器（adapter）”的形式接入。业务模块只依赖接口，具体用哪个服务由配置决定，可以随时替换或后续再接。规则详见 `AGENTS.md` 第 5 节。

## 能力清单

| 能力     | 目录              | 注入 token            | 使用方 | 用途                                                              | 当前适配器                                       | 后续可接入             |
| -------- | ----------------- | --------------------- | ------ | ----------------------------------------------------------------- | ------------------------------------------------ | ---------------------- |
| Agent    | `agent/`          | `AGENT_PORT`          | video  | 短剧脚本编写、视频分析                                            | mock（仅测试）、OpenAI 兼容云端文本模型          | 其他文本模型协议       |
| 图像生成 | `image-gen/`      | `IMAGE_GEN_PORT`      | video  | 角色三视图设定图生成与编辑                                        | mock（仅测试）、DashScope、OpenAI Images        | 其他图像模型           |
| bot 校验 | `reviewer/`       | `REVIEWER_PORT`       | video  | 校验视频分析与视频脚本，生成结构化评分表                           | mock、rakazo                                     | 其他 bot 平台          |
| 视频生成 | `video-gen/`      | `VIDEO_GEN_PORT`      | video  | 镜头生成                                                          | mock（仅测试）、DashScope Wan                    | 其他视频模型           |
| 存储     | `storage/`        | `STORAGE_PORT`        | video  | 媒体与附件存储                                                    | mock（进程内存）、local（本地磁盘）、oss（阿里云私有对象） | MinIO / S3             |
| 视频下载 | `video-download/` | `VIDEO_DOWNLOAD_PORT` | video  | 按视频页链接下载视频文件（按链接分析）                             | mock（内置 3 秒两镜头样例视频）、ytdlp           | 平台开放 API、下载服务 |

## 已接入的真实服务

### 云端模型接入（当前）

- 文本、图像与视频模型只使用云端服务；每个模型条目自带 API 格式、请求地址与密钥，全部来自「模型设置」，不写在环境变量里；适配器每次调用通过 `MODEL_RUNTIME` 读取当前条目。
- `AgentModule` 导出 `OpenAiCompatibleAgentAdapter`，负责脚本与视频分析的 JSON 结构化输出；`ImageGenModule` 导出云端图像适配器，负责角色三视图生成与编辑；`VideoGenModule` 导出 `DashScopeVideoAdapter`，负责镜头视频的创建任务、轮询与下载。
- 地址由 `model-endpoint.ts` 统一解析：`full` 模式按条目里的完整 URL 原样请求，`base` 模式按 API 格式拼接标准路径（文本 `/chat/completions`、图像 `/images/generations` 与 `/images/edits`、DashScope 原生 `services/aigc/...`）；厂商根地址由已知路径反推，供 `/models` 探测与任务查询复用。图像编辑地址优先替换生成地址的最后两段路径（保留路径前缀），推不出时才退回厂商根地址。
- 厂商响应先兼容已知形态再断言：DashScope 图像既接受「同步返回图片」，也接受「只返回任务标识」的异步形态（按任务轮询取图），两者都不匹配时才报可读的解析错误。
- 角色设定图任务在提交时把图像模型标识写进队列数据，适配器按标识解析配置；模型已被删除时本轮直接失败并给出可读原因，不会静默改用另一个模型。
- 适配器按 API 格式选择协议：文本只接受 `openai-chat-completions`，图像接受 `openai-images` 与 `dashscope-image`，视频只接受 `dashscope-video`；格式与模型类型不匹配时报不可重试错误。
- 未配置模型、条目缺少密钥或模型能力不满足时，业务层抛出 `MODEL_NOT_CONFIGURED` / `VALIDATION_FAILED`，不会回退到 mock。
- 连通性测试 `POST /api/v1/model-settings/test` 只探测请求体中的值：OpenAI 系与 DashScope 图像 → `GET {根地址}/models`（DashScope 走兼容模式），DashScope 视频 → 查任务接口；超时 8 秒，失败返回可读原因。
- 可用模型列表 `POST /api/v1/model-settings/available-models` 同样读请求体，成功返回 `{ models, message }`，失败返回空列表与原因，不写库。
- mock 适配器保留在 `adapters/mock.adapter.ts`，只用于单元测试与显式注入，不进入生产模块。

### 历史适配器（已移除）

以下 Mastra 与 ComfyUI 说明仅用于理解旧版本数据，当前代码不再包含这些适配器。

- 配置：`AGENT_PROVIDER=mastra`、`MASTRA_API_URL`（必填，`mastra dev` 默认 `http://localhost:4111`）、`MASTRA_API_KEY`（Mastra 开启鉴权时填写，作为 Bearer token 发送）、`MASTRA_AGY_WORKFLOW_ID`（默认 `agy-task`）、`MASTRA_CODEX_WORKFLOW_ID`（默认 `codex-task`）、`MASTRA_REQUEST_TIMEOUT_MS`、`MASTRA_POLL_INTERVAL_MS`；`MASTRA_ENGINE` 与各能力的 `MASTRA_*_ENGINE` 只是回退值（模型设置页保存过的配置优先）。
- 引擎（CLI）按能力选择：`MASTRA_ENGINE=agy|codex` 为回退的默认值（未配置时为 `agy`），下列变量可单独覆盖，留空沿用默认值。`engineOf(能力)` 返回 `{ id: 'agy'|'codex', label: 'Mastra（<workflow> → <cli>）' }`；`engine` 为 `{ id: 'mastra' }`，label 展示当前全局默认引擎。

  | 能力                        | 覆盖变量                       | 调用方式                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
  | --------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 短剧脚本 `video-script`     | `MASTRA_VIDEO_SCRIPT_ENGINE`   | `outputFormat: 'json'` + 调用方给出的 JSON Schema，可带一张参考图片                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
  | 视频分析 `video-analysis`   | `MASTRA_VIDEO_ANALYSIS_ENGINE` | `mode: 'plan'`、`outputFormat: 'json'` + 调用方给出的 JSON Schema；关键帧写为 `frame-01.<ext>`…，按时间顺序在提示词中列出；返回未经业务校验的对象                                                                                                                                                                                                                                                                                                                                                                                                              |
  | 角色设定图 `product-views`  | `MASTRA_PRODUCT_VIEW_ENGINE`   | `generateProductViews`：`mode: 'accept-edits'`、`cwd` 为本次调用的临时工作目录，提示词给出主体说明（视频模块传入角色名、人设、短剧标题、用户文案与参考图片描述）并要求生成一张“设定图”（同一张横向画布上从左到右画出该主体的正面、侧面、背面），可附用户原图与当前设定图（有修改意见时在其基础上调整），并要求把图片另存为工作目录中的 `sheet.png`；`outputFormat: 'json'` + `{ image: string | null }`（生成图片的本机路径）。agy 生图会写到自己的会话目录（`~/.gemini/antigravity-cli/brain/`），适配器先读工作目录中的另存副本与回复的路径，只读取 realpath 位于本次工作目录或 agy 信封中 `conversation_id` 对应的真实会话子目录内、不超过 20 MB、文件头为 PNG/JPEG/WebP 的图片。拒绝共享根目录、其他会话及跨会话链接。codex 和缺少有效会话编号的 agy 只能使用本次工作目录；agy 最终回复不是 JSON（常见于反复重画后只回复进度说明）时，按信封中的 `conversation_id` 到该会话目录顶层取修改时间最新的图片补回，都没有时才报错。超时 `PRODUCT_VIEW_TIMEOUT_MS`（默认 1200000）。mock 返回一张确定性的纯色 PNG（颜色由主体说明与修改意见的哈希决定） |

- 两个 workflow 的输入相同：`{ task, timeoutMs(≤1800000), outputFormat?, mode?: plan|accept-edits|auto, cwd?, addDirs?(≤10), jsonSchema?, webSearch? }`，`codex-task` 另有 `images?`（绝对路径，≤10，对应 `codex exec -i`）；输出均为 `{ output, engine, durationMs }`。
- 图片（参考图片、关键帧）写入 `<系统临时目录>/knowframe-agent/<幂等键>/`，路径附在提示词中，调用结束后删除。agy 通过 `addDirs` 授权读取该目录；codex 额外通过 `images` 附带图片（超过 10 张时均匀抽取，提示词中仍列出全部路径）。因此 Mastra 必须与 KnowFrame 运行在同一台机器上。
- agy 只能从命令行参数（`--print`）接收提示词，而 Windows 整条命令行最长 32767 个字符，超长会以 `spawn ENAMETOOLONG` 失败。因此提示词超过 `AGY_INLINE_TASK_MAX_CHARS`（8000 字符）时，适配器把完整提示词写入 `<系统临时目录>/knowframe-agent-task/<幂等键>/task.md`，`task` 只传读取该文件的说明并通过 `addDirs` 授权该目录，调用结束后删除。codex 通过 stdin 接收提示词，不受影响。
- `outputFormat: 'json'` 的结果解析：
  - agy 输出 JSON 信封 `{ status?, response?, structured_output?, denied_actions? }`：`status` 存在时必须为 `SUCCESS`；优先使用 `structured_output`，否则把 `response` 当作 JSON 解析（允许外层包裹 json 代码块）。都没有时报不可重试错误，并列出 `denied_actions` 中被拒绝的操作。
  - codex 输出最后一条消息本身（JSON 文本，没有信封，允许外层包裹 json 代码块）。
  - codex 按 OpenAI 严格结构化输出规则校验 JSON Schema：每个对象都要 `additionalProperties: false` 且 `required` 列出全部属性。适配器内置的 schema 已满足；调用方传入的 `outputSchema`（脚本、视频分析）需自行满足。
- 幂等运行协议（runId 即调用方的幂等键；运行属于能力当前引擎对应的 workflow）：
  1. `GET /api/workflows/:id/runs/:runId?fields=result,error`：404 时 `POST /create-run?runId=` + `POST /start?runId=`（body `{ inputData }`）；`pending`（已创建未启动）时补发 start；`success` 直接复用结果；`running` 继续轮询。
  2. 每隔 `MASTRA_POLL_INTERVAL_MS` 轮询一次，直到终态。超过调用方超时 + 60 秒仍未结束时 `POST /runs/:runId/cancel`（尽力而为）并报超时。
- 网络错误、请求超时、HTTP 408/429/5xx、轮询中运行记录消失（Mastra 内存存储重启）视为可重试；其他 4xx、运行终态不是 `success`、整体超时、返回格式不符视为不可重试。`create-run` 返回 404 说明 Mastra 中没有该 workflow，需检查 `MASTRA_AGY_WORKFLOW_ID` / `MASTRA_CODEX_WORKFLOW_ID`。

### Rakazo（bot 校验）

- 配置：`REVIEWER_PROVIDER=rakazo`、`RAKAZO_URL`、`RAKAZO_API_KEY`（均必填，key 在 Rakazo“设置 → API keys”中创建）、`RAKAZO_VIDEO_ANALYSIS_BOT`（默认 `KnowFrame 视频分析校验`）、`RAKAZO_VIDEO_SCRIPT_BOT`（默认 `KnowFrame 视频生成校验`）、`RAKAZO_REQUEST_TIMEOUT_MS`、`RAKAZO_POLL_INTERVAL_MS`（≥1000）、`RAKAZO_REVIEW_TIMEOUT_MS`（由业务模块作为 `ReviewInput.timeoutMs` 传入）。
- 每类校验对象使用不同的 bot（名称或 id），bot 需先在 Rakazo 中创建；`reviewerOf(对象)` 返回 `{ id: <bot>, label: 'Rakazo · <bot>' }`，写入评分表的 `reviewer`。
- 调用 Rakazo bot API（`${RAKAZO_URL}/api/v1`，`Authorization: Bearer <key>`，每个 key 每分钟 60 次请求）：
  1. `POST /tasks` body `{ bot, input }`（不使用 `callback_url`），`input` 为适配器组织的中文评分提示词：评分维度（key、名称、说明）、评分规则、要求的 JSON 格式，以及 `<待审材料>` 中的业务材料。
  2. 每隔 `RAKAZO_POLL_INTERVAL_MS` 调用 `GET /tasks/:id`，直到 `completed`、`failed`、`cancelled` 或超过 `timeoutMs`。
  3. `needs_input` 时补发一次 `POST /tasks/:id/messages`（要求不要提问、直接回复 JSON），并跟随返回的任务 id（任务已结束时 Rakazo 会新建任务）；再次 `needs_input` 时报不可重试错误并带上 bot 的问题。
- 评分表解析：从 `output` 中提取最后一个顶层 JSON 对象（允许说明文字与 json 代码块），Zod 校验 `verdict`、`score`（0–100，小数四舍五入）、`dimensions`（必须与给定维度的 key 完全一致，不多不少不重复，名称按 shared 中的维度补全）、`issues`、`summary`，超长文字截断到 shared 中的上限，最后用 `ScorecardSchema` 校验。
- 幂等：同一进程内以幂等键记住已创建的任务（最多 500 个），重试时复用进行中或已完成的任务，并发的同键调用共用一次执行；记住的任务已不存在（404）时重新创建。进程重启后会重新创建任务。
- 错误：网络错误、请求超时、HTTP 408/429/5xx、任务 `failed`、整体超时（Rakazo 没有取消接口，任务保留，重试时继续等待）视为可重试；轮询中遇到 429 按 `Retry-After` 等待后继续。HTTP 401/403（检查 `RAKAZO_API_KEY`）、创建任务返回 404 或提到 bot 的 400（`Rakazo 中没有 bot「<名称>」，请先创建`）、任务 `cancelled`、坚持追问、回复中没有合规评分表视为不可重试。
- 日志只记录任务 id、状态、结论、分数与耗时，不输出 API Key 与 bot 回复全文。
- 只读检查：`RakazoReviewerAdapter.listBots()` 调用 `GET /models`，返回当前 key 可用的 bot（`{ id, name }`）。

### yt-dlp（视频下载）

- 配置：`VIDEO_DOWNLOAD_PROVIDER=ytdlp`、`YTDLP_PATH`（默认 `yt-dlp`，Windows 可用 `winget install yt-dlp.yt-dlp` 安装）、`YTDLP_COOKIES_FILE`（可选，Netscape 格式；抖音等平台需要登录态时填写）。音视频合并使用 `FFMPEG_PATH`（配置为路径时以 `--ffmpeg-location` 传入，为命令名时由 yt-dlp 在 PATH 中查找）。下载超时由业务模块传入（`VIDEO_DOWNLOAD_TIMEOUT_MS`）。
- 接口的 `simulated`：mock 为 `true`（任何链接都返回同一段样例视频），yt-dlp 为 `false`；业务模块据此标记分析记录，切换到真实下载后重新下载。mock 下载会启动告警。
- 每次下载在 `<系统临时目录>/knowframe-download-<jobKey>-<随机串>/` 中执行，参数以数组传入、不经过 shell：`--no-playlist`、画面不超过 1080p、合并为 MP4、`--max-filesize` 为调用方给出的上限，输出为 `video.<ext>`；读回文件后删除目录。连接被重置等瞬时网络错误在总超时内自动重跑，默认最多 2 次。超时时结束整个进程树（Windows 用 `taskkill /T`）。
- 错误：不支持的链接、视频不存在或私密、需要登录或 cookies、超过大小上限（yt-dlp 跳过下载但正常退出，按输出判断）、找不到 yt-dlp 视为不可重试；其他失败（网络等）与超时视为可重试。错误消息附 yt-dlp 输出中的 ERROR 行。
- mock：任何链接都返回内置的 3 秒竖屏 MP4（1.5 秒处切换镜头），域名以 `.invalid` 结尾时报“视频不存在”。

### 本地磁盘（存储）

- 配置：`STORAGE_PROVIDER=local`、`STORAGE_LOCAL_DIR`（默认 `storage`，相对 `apps/server` 或绝对路径）。
- key 以 `/` 分隔映射为根目录下的子目录（如 `video-studio/renders/<id>/attempt-1.mp4`）；绝对路径、`..`、`.`、空段、反斜杠、冒号等越出或可能越出根目录的 key 一律拒绝（不可重试）。
- 写入先落 `<文件>.tmp-<随机串>` 再重命名，读取不存在的 key 返回 `null`。仅适用于单机部署，多实例部署需改用对象存储。
- 流式能力：`stat` 返回文件大小，`getStream` 以 `fs` 读取流按闭区间字节范围读取，`putFile` 把本地文件（如上传临时文件）复制到 key（同样先写临时文件再重命名，源文件保留，源文件不存在时不可重试）。local 与 mock 不支持签名链接，媒体接口改为流式返回。

### 存储接口与媒体播放

- `StoragePort` 同时提供 Buffer 读写（`put` / `get`，只给抽帧、合成等确实需要完整字节的调用方）与流式能力：`stat(key)`、`getStream(key, range?)`、`putFile({ key, filePath, contentType })`，以及可选的 `createReadUrl(key)`（返回 `null` 表示该对象不能通过链接访问）。
- 媒体接口（成片、分析视频、镜头素材、参考图片）先用 `stat` 确认存在与大小；存储能签名时 302 跳转到短期 GET 链接（有效期 `OSS_SIGNED_URL_TTL_SEC`，默认 900 秒，响应 `Cache-Control: no-store`），否则按 Range 流式写出（200 / 206 / 416，HEAD 只写头），不把整个对象读入内存，客户端中断时销毁读取流。
- 上传视频（成片、视频分析）由 multer 写入 `<系统临时目录>/knowframe-uploads/`（上限沿用 `VIDEO_MAX_UPLOAD_BYTES`），流式计算 sha256 后经 `putFile` 写入存储；请求结束后无论成功失败都由 `UploadCleanupInterceptor` 删除临时文件。
- mock 存储只在单个进程内存中：`NODE_ENV=production` 或 `API_RUN_WORKERS=false`（API 与 worker 分进程）时启动校验直接失败。worker 进程使用同一套校验，共用同一份 `.env` 时同样拒绝；若给 worker 单独配置环境且未设 `API_RUN_WORKERS=false`，校验无法发现分进程，仍需自行保证使用 local（共享目录）或 oss。

## 每个能力的目录结构

```text
<能力>/
├── <能力>.port.ts        # interface、输入输出类型与 Symbol token
├── <能力>.module.ts      # 按 <能力>_PROVIDER 环境变量选择适配器
└── adapters/
    ├── mock.adapter.ts
    └── <服务名>.adapter.ts
```

## 新增适配器步骤

1. 在 `adapters/` 下新建 `<服务名>.adapter.ts`，实现对应的 port 接口。
2. 处理超时、错误转换（`IntegrationError`，标明是否可重试）和返回数据的 Zod 校验。
3. 在 `configs/env.config.ts` 的 provider 可选值中加入服务名，在 `<能力>.module.ts` 的 switch 中注册，并在 `.env.example` 中补充所需变量。
4. 编写适配器测试（mock 外部 HTTP）。
5. 更新本文件的能力清单。

## ComfyUI 视频生成（已接入）

video-gen 现由 video 模块调用，通过 prepare / submit / findSubmission / getStatus / getResult 分离输入快照、付费提交、核对与下载。VIDEO_GEN_PROVIDER=comfyui 选择直连适配器，默认仍为 mock；不经 Mastra 转发。

当前工作流 happywan-t2v-v2：HappyWan Preview Text To Video → PreviewAny（结果 URL），另由 PreviewAny 输出厂商 task id。历史 v1 保留恢复能力。画质（480P/720P/1080P）与模型标识由调用方按任务传入：VideoClipService 每任务从模型设置解析目录默认模型与默认画质（数据库 → `COMFYUI_VIDEO_RESOLUTION` → 内置默认 720P），并按目录校验「模型在目录中、画质被该模型支持」；两者写入持久化请求快照，恢复时使用快照（旧快照缺省按 720P、happywan）。适配器自身的 `defaults` 只是兜底规格。音轨由请求快照的 `audio` 决定：为 true 时三种工作流均开启 HappyWan 原生声音，未传或 false 时关闭且快照中不写该字段（旧快照哈希不变）；mock 遵循相同规则。时长 2–45 秒。节点与映射固定在 happywan-workflow.ts，运行时不读取可变 userdata 模板。修改节点需保留旧版本恢复能力并发布新版本。

配置：COMFYUI_API_URL（不含凭据的 HTTP(S) 地址）；COMFYUI_REQUEST_TIMEOUT_MS 默认 120000；COMFYUI_POLL_INTERVAL_MS 默认 5000；COMFYUI_GENERATION_TIMEOUT_MS 默认 3900000；COMFYUI_MAX_VIDEO_BYTES 默认 209715200。真实生成要求持久化 storage 和本机 ffmpeg / ffprobe（video 模块 `compose/` 合成成片）。百炼生成凭据保留在 ComfyUI 插件端；长期 Bucket 由 KnowFrame 后端配置；ComfyUI 临时 Bucket 在插件端配置，凭据不写入工作流、任务或日志。

POST /prompt 不重试，使用 extra_data.knowframe_request_id 关联持久化请求键。恢复时查队列和最近 200 条历史；未找到不代表未执行。GET /history/{promptId} 校验状态及节点 3 的 text 结果链接；v2 由 KnowFrame 下载，链接过期时查询原任务刷新。历史 v1 校验 images 文件并从配置实例 /view 下载；若已输出 task_id、仅保存节点失败，则查询原任务结果。恢复下载仅允许 HTTPS 的 dashscope-<字母数字>.oss-accelerate.aliyuncs.com MP4 地址，不跟随重定向，不记录签名链接；两条路径均限制体积并校验 MP4 文件头。HTTP 400 拒绝提交标为明确失败，网络与不完整提交响应标为未知。厂商错误正文与堆栈不会透传业务页面。

图生视频工作流 `happywan-i2v-v1`：输入快照带 `firstFrame { key, sha256, extension }` 时选择 HappyWan Preview Frame To Video，首帧图（人工上传的首帧图）在付费提交前通过 `POST /upload/image` 上传到 ComfyUI，并按 sha256 校验上传内容，由 LoadImage（节点 5）读取；首帧图读取或上传失败抛 `VideoGenAssetError`（尚未付费提交，镜头退回 pending 可安全重试）。首帧进入 `inputHash`，更换首帧图会生成新素材，相同首帧与规格的素材继续复用。`validateRequest` 要求 i2v 快照与首帧一致。没有首帧与参考图时仍使用文生视频 `happywan-t2v-v2`。

参考图生视频工作流 `happywan-r2v-v1`：输入快照带 `references: [{ key, sha256, extension }]`（1–50 张，与首帧互斥）时选择 HappyWan Preview Reference To Video（`reference_task_type: 'reference'`），全部参考图在付费提交前按顺序通过 `POST /upload/image` 上传并校验 sha256，由 LoadImage 节点 10、11… 读取，依次接到节点的动态输入 `image_01`、`image_02`…（提示词中称为 图1、图2…，编号与图片顺序一致）。任一参考图缺失、数量不符或哈希不一致抛 `VideoGenAssetError`（不可重试，镜头退回 pending）。参考图进入 `inputHash`，增删或换图会生成新素材。`validateRequest` 要求 r2v 快照必须带参考图。

mock 只返回确定性任务和文件头供离线测试，付费素材入口在 mock 下不启用。

## KnowFrame 统一 OSS 存储

`STORAGE_PROVIDER=oss` 选择官方 SDK 的 V4 签名适配器，统一保存所有视频模块媒体。KnowFrame 的 `OSS_*` 仅配置独立长期 Bucket 及其 RAM 凭据；ComfyUI 插件需要的临时 OSS 使用另一 Bucket，在插件端配置；建议使用独立 RAM 用户隔离权限。配置、迁移、回退与验收见 [storage/README.md](./storage/README.md)。所有媒体 URL 与数据库对象 key 保持不变，配置不完整时启动校验失败，默认仍为 mock。媒体接口在 OSS 下 302 跳转到短期签名链接，由浏览器直接按 Range 读取 OSS；上传使用 SDK 按文件路径流式上传；`stat` 使用 GetObjectMeta（HeadObject 可能因 gzip 丢失真实大小），`getStream` 使用带 Range 头的流式 GET。

视频生成前审核复用 AgentPort.analyzeVideo 核对用户原图、角色设定图、首帧与补充参考图。视觉证据以文字交给 ReviewerPort，视频脚本审核按素材、剧本和运镜三个维度返回分析、分段编号和补充建议。审核过程不提交 ComfyUI 生成。

剧本和运镜优化复用 `AgentPort.draftVideoScript`，分别约束剧本文字和分镜画面的输出。模拟适配器按所选镜头返回确定性的字幕或画面，保留全局字段。
