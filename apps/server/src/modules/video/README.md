# video — 短剧制作模块

平台唯一的业务模块，覆盖短剧制作与视频分析两条链路：

- **短剧工作室**（`studio/`、`views/`、`clips/`、`compose/`、`references/`、`publish/`）：两条创作路径——用户提供创作想法并（可选）选择短剧题材，或直接提交自备剧本；云端文本模型异步产出带分镜、场景、出场角色、台词、发布文案、Hashtag 与创作依据的脚本（自备剧本只做分镜化，不改剧情），bot 校验（可按配置自动修订）后逐角色用云端图像模型生成角色设定图并人工确认，经云端视频模型生成镜头素材、FFmpeg 合成成片，成片可评分；发布为人工登记制，用户在平台手动发布后登记链接并人工填报数据。默认产出单条 3–5 分钟短片，不做连集。
- **视频分析**（`analysis/`）：上传参考 / 竞品视频或填写视频链接（服务端下载后分析），按镜头抽帧交给 Agent 按剧本、运镜、产品与补充维度结构化拆解，再由 bot 校验生成评分表。

## 结构

| 位置 | 职责 |
| --- | --- |
| `studio/` | 生成任务的创建、查询、整稿重写、定向优化、分镜保存与生成前审核、镜头与剪辑提交、成片与评分、发布文案修改、媒体读取；含脚本提示词与规范化、自动修订、评分汇总、媒体签名与流式交付、视频上传校验 |
| `studio/video-generation.service.ts` | 生成任务的创建（含参考图片写入存储）、查询、重新生成脚本、定向优化、生成前审核、镜头与剪辑提交、发布文案修改；只有与审核版本一致的内容才能提交镜头生成 |
| `studio/video-studio-job.service.ts` | 执行队列里的脚本、镜头与合成步骤：调 Agent 写脚本并规范化、渲染时生成镜头并保存成片（同任务内按 `sha256` 去重）、按快照合成，每次写回都带 `attempt` 与前置状态做条件更新 |
| `studio/script-prompt.ts`、`studio/script-drama-prompt.ts`、`studio/script-normalize.ts` | 纯函数：脚本提示词（两种形态：自备剧本分镜化 / 创作想法 + 短剧题材创作；含画面风格、参考图片、上一版脚本与修改意见、原生声音与字幕开关、发布文案 / Hashtag / 创作依据要求）、短剧题材段落（题材用途、剧情节拍、情绪基调、叙事人称、节奏、核心冲突、结尾引导与剧情自洽红线）、Agent 输出与用户编辑的规范化（镜头时间轴首尾相接并恰好覆盖成片时长、Hashtag 与创作依据规整） |
| `studio/production-review.ts`、`studio/targeted-revision.ts`、`studio/script-auto-revise.ts` | 纯函数：把送审的脚本、分镜与图片摘要绑定到审核结果；用选中意见与当前稿件构造定向输出约束（只改允许的字段与指定镜头，不重排时间轴）；判定是否自动修订并整理 `revisionNote` |
| `studio/video-script-review.service.ts`、`studio/video-review-assets.service.ts`、`studio/script-review-material.ts` | 脚本 bot 校验：组织文字材料与图片证据，提交 `video-review` 队列；视觉 Agent 逐图核验素材一致性，只把文字证据交给 bot |
| `studio/video-rating.service.ts`、`studio/rating-summary.ts`、`studio/media.util.ts` | 成片列表与上传（流式写存储，按 `sha256` 全局去重）、评分 upsert 与汇总；图片 / 视频格式识别与 Range 解析 |
| `studio/media-response.ts`、`studio/media-delivery.service.ts` | 媒体响应：存储可签发短期链接时 302 跳转，否则按 Range 流式写出；成片、分析视频、镜头素材、设定图与参考图片共用 |
| `studio/video-upload.ts`、`studio/video-studio.jobs.ts`、`studio/video-studio.processor.ts` | 视频上传的 multer 配置与检查（文件头识别、流式 sha256）；队列任务数据、确定性 jobId 与步骤状态映射；`video-studio` 队列处理器（并发 1，只在 `video-worker.module.ts` 注册） |
| `views/` | 角色设定图：查询、生成 / 重新生成、人工上传替换、切换历史版本、确认，以及渲染读取已确认的设定图；含 jobId、存储 key、映射与处理器（并发 1） |
| `references/` | 首帧图（每个任务一张，再次上传替换）与参考图（最多 6 张）的上传、查询、删除与读取；删除只删记录，存储中的图片保留供已提交镜头的请求快照恢复 |
| `clips/` | 镜头素材：生成计划（`clip-plan`：逐镜头 / 整段两种生成方式，参考图 / 首帧两种引导方式）、查询与复用、执行服务（`video-clips` 队列，提交前持久化为 `submitting`，付费提交不自动重试）、配图补边（`clip-image-fitter`）、逐镜头分镜参考图（上传 / 删除 / AI 生成与渲染读取）与只读控制器 |
| `compose/` | 成片合成器（`CLIP_COMPOSER`）：把镜头素材按时间轴裁切、缩放补边、拼接并按 `captionsEnabled` 叠加字幕，保留素材原生声音或输出静音；`compose-plan` 生成 ffmpeg 参数数组；占位合成器只用于单元测试 |
| `media/` | 媒体工具：ffmpeg / ffprobe 的数组参数调用（`process.util`）、字幕折行与中文字体查找（`ffmpeg-plan`）、配图补白边（`image-padder`）与统一的渲染错误类型 |
| `publish/` | 发布登记与数据：登记、列表与排序、汇总、详情、单条趋势、人工填报；`publication-metrics` 负责互动率与汇总的纯函数计算 |
| `analysis/` | 视频分析：上传与按链接创建、ffprobe / 抽帧参数与时间点、抽帧器、提示词与规范化、校验材料、服务、执行服务、校验服务、处理器与控制器 |
| `review/` | `video-review` 队列：任务数据与 jobId、处理器（并发 2，分派脚本校验与分析校验） |
| `settings/` | 模型设置：`app_settings` 的读写（密钥只回传掩码、`version` 乐观锁）、分层运行时解析（数据库 → 环境变量 → 默认，带 1 秒缓存与保存即时失效）、镜头模型目录校验与连通性测试 |
| `entities/` | `video_generations`、`video_clips`、`video_product_views`、`video_reference_images`、`video_shot_references`、`video_renders`、`video_ratings`、`video_analyses`、`video_publications`、`video_publication_snapshots`、`app_settings` |
| `video.events.ts` | 对外发布的领域事件：`video.script.settled`（`{ generationId, error }`），脚本落定或彻底失败时在 worker 进程内发布 |
| `video-worker.module.ts` | 注册 6 个队列的处理器；只被 worker 进程（或 `API_RUN_WORKERS=true` 的 API 进程）引入 |

## 视频工作室

### 接口（`/api/v1`，Swagger 标签“视频工作室”）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /video-studio/meta` | 当前脚本引擎（`scriptEngine`）、镜头生成引擎（`clipEngine`，附未选择时的默认画质与模型）与合成引擎（`renderEngine`） |
| `GET /video-generations` | 生成任务列表（分页），按创建时间倒序 |
| `POST /video-generations` | multipart：`inputText`（创作想法）、`userScript`（自备剧本，≤20000 字）、可选 `image`（PNG/JPEG/WebP，作为首帧参考）、`durationSec`（默认 180）、`aspectRatio`（必填，9:16 / 16:9 / 1:1）、`outputLanguage`、可选 `visualStyle`（预设见 shared 的 `VIDEO_VISUAL_STYLE_PRESETS`，也可手动填写）、`clipAudio`（默认 false）与 `captionsEnabled`（默认 true），以及短剧字段 `genreId` 与可选的 `mood`、`narrativePerson`、`pace`、`coreConflict`、`ctaId`（没有 `genreId` 时传短剧选项返回 400；未填的选项按题材预设补全后存入 `drama_options`）。创作想法、自备剧本与图片至少一项，且 `userScript` 与 `genreId` 互斥；时长上限 300 秒。返回 202，异步写脚本 |
| `GET /video-generations/:id` | 详情，含 `running` / `interrupted`、脚本校验与生成前审核状态 |
| `POST /video-generations/:id/script` | 重新生成脚本，可附 `revisionNote`；执行中返回 409 |
| `POST /video-generations/:id/revisions` | 按 `target`（`script` 或 `camera`）定向优化。提交 `attempt`、`reviewedAt`、`revisionNote`、`shotNumbers`（从 1 开始、不可重复），返回 202。草稿或审核版本过期、分镜不存在、任务执行中均返回 409 |
| `POST /video-generations/:id/production-reviews` | 保存当前 `attempt` 对应的脚本、分镜与镜头设置并提交生成前审核，返回 202；角色设定图未确认、版本冲突或任务执行中返回 409。不接受 `regenerateClipIds` |
| `POST /video-generations/:id/clip-runs` | 按已审核内容生成镜头素材，成功后状态为 `clips_ready`，忽略字幕开关 |
| `POST /video-generations/:id/compositions` | 用已有镜头合成：提交 `attempt`、按镜头排列的 `clipIds`、`captionsEnabled`、`keepAudio` 与 `captions`（秒，可有间隙，禁止重叠与越界），异步合成；失败可修改后重试，不触发生成 |
| `POST /video-generations/:id/render` | 一键渲染：标题、脚本、分镜与提示词必须与已审版本一致，没有脚本或执行中返回 409，角色设定图未确认返回 409 `PRODUCT_VIEWS_NOT_CONFIRMED`；可选 `clipAudio`、`captionsEnabled`、`regenerateClipIds`、`clipResolution`、`clipModel`、`clipSplitMode`（`per_shot` / `single`）与 `clipGuideMode`（`reference` / `first_frame`，首帧模式需先上传首帧图） |
| `POST /video-generations/:id/script-reviews` | 重新提交脚本 bot 校验，返回 202；没有脚本、执行中或校验中返回 409 |
| `PATCH /video-generations/:id/publish-copy` | 修改发布文案 `publishCopy` 与推荐 Hashtag `hashtags`（至少一项），不影响脚本与成片；没有脚本或正在写脚本时返回 409 |
| `GET /video-generations/:id/image` | 读取创建时上传的参考图片 |
| `GET /video-generations/:id/clips` | 镜头素材进度与历史，最多返回最近 200 条 |
| `GET /video-generations/:id/clips/:clipId/media` | 读取一条镜头素材（签名跳转或带 Range 流式返回） |
| `GET /video-generations/:id/product-views` | 角色设定图：按角色分组的 `characters[]`（`characterName`、当前选用 `current`、历史版本 `history` 与该角色是否已确认）、整体是否已确认与是否生成中 |
| `POST /video-generations/:id/product-views` | 为全部角色各生成一张设定图（可附 `note` 修改意见，已生成的角色在其当前选用版本上调整），返回 202，客户端轮询到 `running=false`；没有角色或生成中返回 409 |
| `POST /video-generations/:id/product-views/confirmation` | 确认全部角色的当前选用设定图（每个角色都已选用且与确认一致才算确认；无角色任务视为已确认）；缺少角色或生成中返回 409 |
| `PUT /video-generations/:id/product-views` | multipart 上传图片（`image` + `characterName`）替换该角色的设定图并立即选用；生成中返回 409 |
| `PUT /video-generations/:id/product-views/selection` | 把某个角色的设定图切换为一张生成成功的历史版本（`{ viewId }`，按该版本所属角色选用） |
| `GET /video-generations/:id/product-views/items/:viewId/image` | 读取一张设定图（签名跳转或流式返回） |
| `GET /video-generations/:id/reference-images` | 首帧图与参考图列表（参考图按上传时间正序） |
| `POST /video-generations/:id/reference-images` | multipart 上传图片（`image`）与 `role`（`first_frame` / `reference`），返回 201；首帧图替换已有的一张，参考图最多 6 张 |
| `DELETE /video-generations/:id/reference-images/:imageId` | 删除一张首帧图或参考图（只删记录，存储中的图片保留） |
| `GET /video-generations/:id/reference-images/:imageId/image` | 读取一张首帧图或参考图 |
| `GET /video-generations/:id/shot-references` | 逐镜头分镜参考图列表（只返回已有记录的镜头与图片，订单按镜头、角色、创建时间） |
| `POST /video-generations/:id/shot-references/:shotIndex/image` | multipart 上传图片（`image`）与角色（`role` = `first_frame` / `reference`）作为该分镜的首帧/参考图；首帧最多 1 张、合计最多 3 张，超限返回 400；整段生成不可用，返回 400 |
| `POST /video-generations/:id/shot-references/:shotIndex/generate` | 用图像模型生成该分镜的首帧/参考图（JSON `role`，异步，轮询列表状态）；首帧最多 1 张、合计最多 3 张，超限返回 400；整段生成不可用，返回 400 |
| `GET /video-generations/:id/shot-references/:referenceId/image` | 读取该分镜的一张首帧/参考图（签名跳转或流式返回） |
| `DELETE /video-generations/:id/shot-references/:referenceId` | 删除该分镜的一张首帧/参考图（同时删除存储中的图片） |
| `GET /video-renders` | 成片列表（分页），附评分次数与最近评分时间 |
| `POST /video-renders` | multipart 上传成片（MP4/MOV/WebM，写入系统临时目录，请求结束后删除）；已上传过相同内容时返回已有成片且 `created=false` |
| `GET /video-renders/:id/media` | 播放成片：签名跳转或流式返回，支持单段 Range（200 完整、206 部分、416 无法满足） |
| `GET /video-ratings` | 评分列表（分页），可按 `renderId`、`raterId` 过滤 |
| `POST /video-ratings` | 提交评分：五个维度 1–5 分、标签与评语；同一评分人对同一成片覆盖已有评分（`created=false`） |
| `GET /video-ratings/summary` | 评分汇总：各维度均分与分布、最强与最弱维度、高频标签、近期评语；可按成片与时间范围过滤 |

### 模型设置（`/api/v1`，Swagger 标签“模型设置”）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /model-settings` | 当前模型设置：模型条目列表（每个条目自带 API 格式、请求地址、地址模式，密钥只返回 `hasApiKey` 与末四位掩码）、各环节默认模型、`version` |
| `PUT /model-settings` | 保存设置，需要提交 `version`；版本不一致返回 409，条目 `apiKey` 留空表示沿用已保存的密钥，`clearApiKey` 显式清空，任何条目缺少密钥返回 400；保存后下一次任务立即生效 |
| `POST /model-settings/test` | 用请求体中的 API 格式、请求地址与地址模式探测连通性（OpenAI 系与 DashScope 图像打 `/models`、DashScope 视频查任务接口，8 秒超时），返回 `{ ok, latencyMs, message }`；不写库，密钥留空且提供 `modelId` 时沿用该条目的已保存密钥 |
| `POST /model-settings/available-models` | 拉取厂商可用模型列表，返回 `{ models, message }`；失败返回空列表与原因，不写库，同样支持留空密钥沿用已保存值 |

模型配置只来自数据库中的用户设置，不再从环境变量或内置模型回退，也没有单独的厂商连接实体。首次读取时若 `app_settings` 为空，只播种空模型列表与未配置的默认值（`version = 0` 表示从未保存过）。`GET /video-studio/meta` 的 `models` 字段返回五个环节的默认模型、视频模型目录与 `configured` 标记，前端据此渲染选项；未配置时提交任务返回 `MODEL_NOT_CONFIGURED`。升级前的「厂商连接 + 模型」由迁移 `UnifyModelEndpoints1798600000000` 转换为逐模型条目，模型沿用连接上的地址与密钥。

### 状态流转

```text
pending → scripting → scripted → rendering → clips_ready → composing → rendered
              ↘ failed（script）   ↘ failed（video）       ↘ failed（compose）
```

- 脚本走 `video-studio` 队列；镜头生成与合成共用 `video-clips` 队列的 `studio-render` 任务，按任务数据里的 `operation`（`clips` / `compose`）分派，两者都受轮次保护。合成只接受 `composing` 状态与对应轮次，失败时保留已提交的剪辑快照与上次成片，可以重新提交。
- 不在执行中的任务都可以重新生成脚本；已有脚本、角色设定图已确认且当前版本审核完成时才可以生成镜头。剪辑只读取已保存的镜头，缺失时提示更换。
- 每次提交一步都用条件更新 `WHERE id = ? AND attempt = <当前值>` 把状态推进到 `scripting` / `rendering` / `composing` 并令 `attempt + 1`，提交成功后再投递队列；并发提交只有一个成功，其余返回 409。
- `running`：状态为执行中且当前 attempt 的队列任务仍在排队或执行。`interrupted`：状态为执行中但队列任务已不存在或已结束（例如 worker 中途退出），此时允许重新提交。
- worker 回写结果时带 `attempt` 与前置状态做条件更新，已被新提交取代的旧任务直接跳过，不覆盖新结果。

### 剧本来源与短剧题材

- 创建任务时可提供 `userScript`（用户自备剧本，≤20000 字）：脚本步骤只做分镜化——严格保留剧情走向、关键台词、人物关系与结局，只把舞台提示改写成可拍摄的画面描述、把书面语台词做轻微口语化，并按设定时长合并或拆分镜头；`userScript` 与 `genreId` 互斥，同时传入会被校验拒绝。
- 未提供剧本时传 `genreId` 进入短剧题材模式：`resolveVideoDramaOptions`（shared）按题材预设补全情绪基调、叙事人称、节奏与结尾引导，核心冲突可不填（由 Agent 按题材自拟一句话冲突），结果存入 `video_generations.drama_options`；自由创作该列为空。
- 共 8 个题材预设（`VIDEO_DRAMA_GENRES`：都市情感、职场逆袭、悬疑反转、家庭伦理、搞笑段子、校园故事、穿越系统流、暖心正能量），每个预设含固定剧情节拍 `structure`、素材提示、默认风格与建议时长区间（前端预填）。成片时长上限 300 秒、默认 180 秒，单镜头不超过 45 秒且不超过视频模型声明的最大时长；结尾引导不含"追更下集"，成片为单条作品。
- 脚本同时产出角色列表 `characters`（`name`、人设 `persona` 与已确认设定图地址 `imageUrl`，最多 6 个，存 `video_generations.characters`），`shots[].characterNames` 只能使用角色列表中的角色名；短剧题材第一个分段必须是 3 秒内的钩子，剧情可虚构但同一任务内人物身份、服装发型、时间线与称谓必须前后一致。
- bot 脚本校验材料附上题材节拍、短剧选项、角色列表与结尾引导，检查节拍顺序、人物自洽与 `[待补充` 占位；自备剧本任务另附剧本原文，并额外检查分镜是否忠实于原文。

### 队列

| 队列 | 任务名 | jobId | 并发 | 重试 |
| --- | --- | --- | --- | --- |
| `video-studio` | `studio-script` | `<generationId>-script-<attempt>` | 1 | `attempts = 1` |
| `video-clips` | `studio-render`（`operation` 区分镜头生成与合成） | `<generationId>-render-<attempt>` / `<generationId>-compose-<attempt>` | 1 | `attempts = 1` |
| `video-product-views` | `product-views-generate` | `<generationId>-views-<round>` | 1 | `attempts = 1` |
| `video-shot-reference` | `shot-reference-generate` | `<generationId>-shotref-<shotIndex>-<round>` | 1 | `attempts = 1` |
| `video-analysis` | `analysis-run` | `<analysisId>-run-<attempt>` | 1 | `attempts = 1` |
| `video-review` | `studio-script-review`、`analysis-review` | `<generationId>-script-review-<reviewAttempt>` / `<analysisId>-review-<reviewAttempt>` | 2 | `attempts = 2` |

- 脚本任务可附 `revisionNote` 或 `revision`；渲染任务可附 `operation`。脚本修改在提交时已写入生成任务，不放进任务数据。
- 脚本、镜头、设定图与分镜参考图耗时长、成本高，失败后由用户决定是否重新提交；投递失败时直接把记录标记为 `failed`。
- bot 校验在外部服务中执行，单独排队，避免与耗时的脚本、生图和渲染互相阻塞。

### 角色设定图

- 脚本完成时不自动生成设定图：只为每个剧情角色（每个角色一张：同一张横向画布上从左到右画出正面、侧面、背面）等待用户在“生成视频”页选择来源，可以逐个上传自己的图片，或让图像模型生成。生成按提交时选定的图像模型执行（模型标识写进任务数据），执行期间切换默认模型不影响已提交的轮次。
- 生成只处理缺图角色：`POST /video-generations/:id/product-views` 省略 `characterNames` 时只为还没有设定图的角色各生成一张，指定 `characterNames` 时只重画这些角色；全部角色都已有图时返回 400。上传（`PUT /video-generations/:id/product-views`，multipart）在生成之前也可以进行，已上传的角色不参与生成。
- 生成任务上的 `product_view_ids` 键为角色名，记录每个角色当前选用的设定图；`product_view_round` 是版本号，每次生成、上传、回选都带版本号做条件更新并加 1，防止并发覆盖，同一轮生成用 `jobId = <generationId>-views-<round>`。worker 发现版本号已变化时跳过过期任务。
- 确认时把每个角色当前选用复制到 `product_views_confirmed_ids`；换一张设定图就自动退回未确认。未确认时提交镜头生成返回 409 `PRODUCT_VIEWS_NOT_CONFIRMED`。「已有图」与确认判定都以「选用记录存在且生成成功」为准，选用指向的记录缺失或未成功时按缺图处理；重写脚本后不在角色列表中的旧角色不再展示、不写入选用。
- 镜头生成使用已确认的设定图：逐镜头模式按 `shots[].characterNames` 取该镜头出场角色的设定图，出场未标注时带全部角色；整段模式带全部角色。
- 排队或执行中的设定图若所属任务已不在队列中（例如 worker 重启），对外显示为已中断的失败，可重新生成。

### 分镜参考图

- 逐镜头拆分生成时，每个分镜最多准备 3 张参考类图片：首帧（`role=first_frame`）最多 1 张、参考图（`role=reference`）若干，合计不超过 3 张，作为该镜头的画面引导；整段一次生成不提供。
- 来源两种：手工上传（`POST /video-generations/:id/shot-references/:shotIndex/image`）或图像模型生成（`POST /video-generations/:id/shot-references/:shotIndex/generate`，按提交时的分镜参考图图像模型执行）。生成输入包括该分镜的剧本画面与字幕、出场角色已确认设定图、上一分镜已生成成功的首帧（画面衔接），以及任务 `videoPrompt` 的画面风格；按 `role` 微调提示词（首帧要求开头画面与该图一致，参考图要求提供画面细节与场景参考）。
- 每张图一条记录、不互相覆盖、不保留覆盖历史；写入前服务端校验首帧 ≤ 1、每镜头总数 ≤ 3。`round` 是该镜头第几次提交生成的版本号，`jobId = <generationId>-shotref-<shotIndex>-<round>`；删除只删除该张图的记录与存储图片，是不可恢复操作。
- 渲染时 `clip-plan` 把每个已生成成功的分镜首帧作为该段首帧（图生视频），分镜参考图作为该段补充参考图（与任务级参考图合并、仍受视频模型参考图上限收敛）；没有分镜首帧时仍按全局首帧/参考图与引导方式配图。

### 脚本初审与生成前审核

- 脚本生成后自动初审，也可通过 `POST /video-generations/:id/script-reviews` 重新提交。初审根据文案和原图描述列出拍摄需求。
- **自动修订**默认关闭（`VIDEO_SCRIPT_AUTO_REVISE_ENABLED`）：开启后，若任务仍处于 `scripted`、自动修订次数未达 `VIDEO_SCRIPT_AUTO_REVISE_MAX_ROUNDS`（默认 2），且评分表结论非 `pass` 或总分低于 `VIDEO_SCRIPT_AUTO_REVISE_MIN_SCORE`（默认 80），就把评分表的总结与问题整理为 `revisionNote`，条件推进 `attempt + 1`、`autoRevisionCount + 1` 并投递新一轮脚本任务；用户手动重新生成脚本时重置 `autoRevisionCount`。
- 生成前审核在角色设定图确认后提交：视觉 Agent 逐图查看用户原图、已确认的设定图、首帧与参考图，对照外观一致性；bot 结合文字证据、分镜、剧本与正负提示词，分别列出素材、剧本和运镜的问题与建议。生成前审核不触发自动修订，由用户决定是否重写或直接继续。
- 审核期间、失败或版本不符时，镜头生成与一键渲染都拒绝提交。API 与 worker 都会核对脚本、分镜、引导模式、声音、字幕、设定图版本与有序图片摘要；仅剪辑已有素材不受影响。
- 定向优化复用脚本队列：剧本只允许改标题、正文、发布文案与选定镜头的字幕；运镜只允许改选定镜头的画面描述及正负提示词。保留分镜时间、字幕轨、引用与上次成片；没有实际修改或结果越界时保留原稿。成功后保留原建议并清除审核版本摘要，需重新审核；不生成设定图、不调用 ComfyUI。
- 校验状态：`pending → running → completed`，重试耗尽后 `failed`。尚未提交过校验的任务返回 pending 与空评分表；`running` 表示当前次数的队列任务仍在排队或执行。
- **脚本落定事件**：校验完成且不再自动修订、校验重试耗尽失败、或提交校验失败时发布 `video.script.settled`（`error = null` 表示可准备素材并审核）；脚本步骤失败时发布带失败原因的同名事件。自动修订进行中不发布，事件只在 worker 进程内发布。
- 成片评分与汇总接口（`/video-ratings`）保留在后端，前端当前没有评分入口。

### 存储 key

| 内容 | key |
| --- | --- |
| 参考图片（创建任务时上传） | `video-studio/generations/<generationId>/input.<ext>` |
| 角色设定图 | `video-studio/generations/<generationId>/characters/<itemId>.<ext>` |
| 首帧图（任务级） | `video-studio/generations/<generationId>/references/first-frame/<imageId>.<ext>` |
| 参考图（任务级） | `video-studio/generations/<generationId>/references/reference/<imageId>.<ext>` |
| 渲染成片 | `video-studio/renders/<generationId>/attempt-<n>.mp4` |
| 上传的成片 | `video-studio/uploads/<sha256>.<ext>` |
| 镜头素材 | `video-studio/generations/<generationId>/clips/shot-<NN>/<clipId>.mp4` |
| 补边后的镜头配图 | `video-studio/clip-inputs/<generationId>/<原图 sha256>.<ext>` |
| 分镜参考图/首帧 | `video-studio/generations/<generationId>/shots/<shotIndex>/<role-dir>/<referenceId>.<ext>` |
| 分析视频 | `video-analysis/<analysisId>/source.<ext>` |

其中 `<NN>` 为 `shotIndex + 1` 的两位零填充；`<role-dir>` 为 `first-frame`（首帧）或 `reference`（参考图）。以上 key 仅对新写入的文件生效，历史文件保持原路径并可继续读取。

### 配置

| 变量 | 作用 |
| --- | --- |
| `VIDEO_SCRIPT_TIMEOUT_MS` | 单次脚本生成超时，默认 300000 |
| `PRODUCT_VIEW_TIMEOUT_MS` | 单次角色设定图生成超时，默认 1200000 |
| `VIDEO_SCRIPT_AUTO_REVISE_ENABLED`、`VIDEO_SCRIPT_AUTO_REVISE_MIN_SCORE`、`VIDEO_SCRIPT_AUTO_REVISE_MAX_ROUNDS` | 脚本自动修订开关、分数线与最大轮数（默认关闭 / 80 / 2） |
| `FFMPEG_PATH`、`FFPROBE_PATH`、`VIDEO_FONT_FILE` | 合成与抽帧使用的可执行文件、字幕字体（留空自动查找系统中文字体） |
| `VIDEO_GEN_REQUEST_TIMEOUT_MS`、`VIDEO_GEN_POLL_INTERVAL_MS`、`VIDEO_GEN_GENERATION_TIMEOUT_MS`、`VIDEO_GEN_MAX_BYTES` | 云端视频生成的请求超时、轮询间隔、最长等待与产物大小上限 |
| `STORAGE_PROVIDER`、`STORAGE_LOCAL_DIR`、`OSS_*` | 媒体存储；`mock` 只存在进程内存中，`NODE_ENV=production` 或 `API_RUN_WORKERS=false` 时启动校验失败，必须用 `local`（共享目录）或 `oss` |
| `API_RUN_WORKERS` | API 进程是否同时消费队列 |
| `RAKAZO_REVIEW_TIMEOUT_MS` | 单次 bot 校验超时，默认 900000（脚本校验与分析校验共用） |

## 视频发布

成片发布为人工登记制：用户把成片手动发布到平台后，调登记接口按投放位置记录发布结果（平台视频链接必填），登记即已发布；之后人工填报播放与互动数据，互动率由服务端按（点赞 + 评论 + 分享 + 收藏）/ 播放计算，每次填报追加一条 `video_publication_snapshots` 趋势快照。没有发布队列、自动发布或数据同步，发布状态只有 `published`。

### 接口（`/api/v1`，Swagger 标签“视频发布”）

| 方法与路径 | 说明 |
| --- | --- |
| `POST /video-publications` | 登记发布：`renderId`、`placement`（单个投放位置）与平台视频链接 `externalUrl`（仅 http/https）必填，`publishedAt` 可选（不传取登记时间），`caption` / `hashtags` 可选（不传时取生成任务的发布文案与推荐 Hashtag）；同一成片同一投放位置重复登记返回 409 |
| `GET /video-publications` | 发布记录列表（分页），可按 `platform`、`placement`、`renderId` 筛选，`sort = recent / views / engagement`（最近登记 / 播放量 / 互动率） |
| `GET /video-publications/stats` | 数据汇总（筛选条件同列表）：记录数、播放与互动合计、互动率、按播放加权的完播率；只统计填报过数据的记录 |
| `GET /video-publications/:id` | 详情，含最近一次填报的数据（还没填报过为 `null`） |
| `GET /video-publications/:id/trend` | 单条数据趋势：每次填报一个点，按时间正序，最多最近 200 个 |
| `PATCH /video-publications/:id/metrics` | 人工填报播放、点赞、评论、分享、收藏、涨粉、平均观看时长与完播率，互动率由服务端计算；每次填报更新记录上的最新数据并写入一条趋势快照 |

## 视频分析

用户上传参考 / 竞品视频，或填写视频链接（服务端经 `video-download` 接口下载），worker 按镜头抽取关键帧交给 Agent 输出结构化分析，再交给 bot 校验并生成评分表。分析结果以**剧本、运镜、产品**三个维度为主（每次都分析），分镜是逐镜头明细，另可选择补充维度：

- **剧本**：主题、开头钩子与手法、叙事结构（时间码段落及作用）、口播与文案要点、行动引导。
- **运镜**（`cameraWork`）：整体镜头语言、拍摄方式（手持、稳定器、固定机位、第一人称等）、运镜手法（名称、出现位置与作用）。
- **产品**：是否出现明确的产品（没有时名称、品类与卖点为空）、名称与品类、卖点、呈现方式、使用场景与目标人群。
- **分镜**：根据关键帧推断的逐镜头列表（时间码、景别、运镜、画面、字幕 / 口播、转场），以及画面风格、声音（推断）与节奏。
- **补充维度**（`aspects`，按分析时的选择输出）：视听包装 `audiovisual`、节奏剪辑 `pacing`、人物出镜 `performer`、爆款因素 `virality`。每个维度给出突出程度 `prominence`（`high` / `medium` / `low`）、概述与要点；未选择的维度不输出。

另有总结、10–20 个简体中文内容标签（每个不超过 20 字；只在详情展示，不进列表、不参与筛选）、可借鉴点与风险。`analysis-normalize` 规整 Agent 输出：时间码钳制到视频时长内并排序、丢弃无效段落与镜头、标签去 `#` 去重并截取上限、补充维度只保留所选且每个维度一条；标签不足 10 个或缺少段落 / 镜头时分析失败。bot 校验材料中段落与镜头带 `[T0:03–0:08]` 时间码（有小数秒时精确到 0.1 秒）、关键帧时间点、运镜与补充维度。

### 接口（`/api/v1`，Swagger 标签“视频分析”）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /video-analyses` | 分析任务列表（分页），可按 `status`、`origin`（`upload` / `link`）过滤 |
| `POST /video-analyses` | multipart：`file`（MP4/MOV/WebM，按文件签名识别）、可选 `title`（留空用文件名）、`sourceUrl`、`note`（关注点）、`aspects`（补充维度，逗号分隔；不传为全部，空字符串表示只分析剧本、运镜、产品）。返回 202，异步分析 |
| `POST /video-analyses/links` | JSON：`url`（http/https 视频页）、可选 `title`、`note`、`aspects`（默认全部）。返回 202，视频在分析任务中下载 |
| `GET /video-analyses/:id` | 详情，含来源、补充维度、关键帧数、`running` / `interrupted`、分析结果与校验评分表；按链接分析下载完成前 `mediaUrl`、`contentType`、`bytes` 为 `null`；`mediaSimulated` 为 `true` 表示视频是 mock 下载的样例视频 |
| `GET /video-analyses/:id/media` | 播放上传或已下载的视频：签名跳转或流式返回并支持单段 Range；还没有视频文件时返回 404 |
| `POST /video-analyses/:id/runs` | 重新分析，返回 202；分析执行中返回 409。下载失败的链接分析重新分析时重新下载，已下载的复用；已有的是 mock 样例视频而当前配置了真实下载时重新下载 |
| `POST /video-analyses/:id/reviews` | 重新校验，返回 202；尚未完成分析或校验执行中返回 409 |

### 状态流转

```text
分析：pending → analyzing → analyzed
                    ↘ failed
校验（仅 analyzed 后）：pending → running → completed
                                     ↘ failed
```

- 提交分析用条件更新 `WHERE id = ? AND attempt = <当前值>` 推进到 `analyzing` 并令 `attempt + 1`，提交成功后再投递队列；投递失败直接标记 `failed`。
- worker 回写时带 `attempt` 与 `analyzing` 前置状态做条件更新；回写 `analyzed` 成功后自动提交校验，提交失败只记日志。
- 校验执行：bot 评分后按同样的条件回写评分表；校验开始时或 bot 返回后发现分析已被重新提交，本次校验作废（`review_status = failed`，原因“分析已重新提交，本次校验作废”），不写入旧结果。

### 抽帧

- `analysis/video-frame-extractor.ts` 在每次分析独立的临时目录中写入视频，经 `media/process.util` 以数组参数调用 ffprobe 读取时长与尺寸，再用 ffmpeg `select='gt(scene,阈值)'` 检测镜头切换（检测失败按一镜到底处理），按镜头规划关键帧：每个镜头取开头与结尾两帧以便判断运镜，短镜头取中间一帧；超过上限时每个镜头一帧并均匀挑选镜头，不足下限时按时长均匀补帧。逐帧抽取 JPEG（长边不超过 768 像素），结束后清理目录。时长未知时只取第一帧；片尾抽不到画面的帧跳过，一帧都没有时分析失败。实际使用的时间点保存在 `frame_times`。
- 按链接分析：任务还没有视频文件时，先通过 `VIDEO_DOWNLOAD_PORT` 下载，按文件签名确认是 MP4/MOV/WebM 后写入存储，再用带前置状态的条件更新写入 `storage_key`、`content_type`、`bytes`、`sha256` 与 `media_simulated`（下载适配器返回样例视频时为 true；任务已过期时跳过）。下载失败时分析标记为 `failed`，原因写入 `error`。

### 配置

| 变量 | 作用 |
| --- | --- |
| `VIDEO_ANALYSIS_TIMEOUT_MS` | 单次 Agent 分析超时，默认 900000 |
| `VIDEO_ANALYSIS_FRAME_COUNT` | 至少抽取的关键帧数（1–16），默认 8；镜头太少时按时长均匀补足 |
| `VIDEO_ANALYSIS_MAX_FRAMES` | 最多抽取的关键帧数（1–32），默认 24 |
| `VIDEO_ANALYSIS_SCENE_THRESHOLD` | 镜头切换检测阈值（ffmpeg scene 分数 0.05–0.9，越小越敏感），默认 0.3 |
| `VIDEO_DOWNLOAD_PROVIDER`、`VIDEO_DOWNLOAD_TIMEOUT_MS`、`YTDLP_PATH`、`YTDLP_COOKIES_FILE` | 按链接下载视频：`mock`（内置样例视频，默认）或 `ytdlp`；下载超时默认 600000，需要登录态的站点填写 Netscape 格式 cookies 文件 |
| `FFMPEG_PATH`、`FFPROBE_PATH` | 抽帧使用的 ffmpeg / ffprobe |
| `RAKAZO_VIDEO_ANALYSIS_BOT` | 分析校验使用的 bot；分析使用的文本模型在模型设置中选择 |

## 依赖

- 业务模块：无。视频模块不 import 其他业务模块，只依赖自己的实体、接入层接口与 `packages/shared` 中的 schema。
- 接入能力：`agent`（写脚本、分析视频）、`image-gen`（生成角色设定图与分镜参考图）、`reviewer`（脚本校验与分析校验）、`video-gen`（云端视频镜头生成）、`storage`（全部媒体读写）、`video-download`（按链接下载待分析的视频）。

## 云端镜头素材

`video-clips` 队列只在 `VideoWorkerModule` 注册，执行镜头生成，不阻塞 `video-studio` 的脚本任务。队列 `attempts=1`；查询与下载遇到可重试接入错误最多连续重试 3 次，耗尽后保留外部引用供下一次渲染恢复，付费提交不自动重试。

- `video_clips` 保存请求快照（厂商、连接、远端模型、接口版本、画质、时长与图片哈希，不含密钥）、`inputHash`、唯一 `requestKey`、状态、外部任务 id 与 `storageKey`。外部引用不作为 API 数据返回。
- `POST /video-generations/:id/render` 可选 `clipAudio`、`regenerateClipIds`、`clipResolution`（480P / 720P / 1080P）与 `clipModel`（模型设置中的视频模型标识）。未传时沿用该任务设置，为空时使用模型设置中的默认视频模型与默认画质。提交前必须已确认角色设定图（首帧模式还需首帧图），并按视频模型能力校验画质、时长、参考图数量、首帧与原生声音。未知或执行中的素材不能勾选重做。
- 素材状态：`pending → submitting → running → generated → succeeded`；明确失败为 `failed`，提交不确定或远端记录丢失为 `unknown`。恢复 `submitting` / `unknown` 时先查询关联标识，禁止直接提交。
- `unknown` 或提交超时的人工收尾：`POST /video-generations/:id/clips/:clipId/abandon` 由用户确认厂商侧没有产出后把素材条件更新为 `failed` 并写入说明，之后按既有流程重新生成；不会自动重提，重提仍可能被厂商计费。轮询回报保留已记录的失败原因，遇到未知状态时不清空 `error`。
- 同生成任务、同镜头序号、相同规范化生成输入复用素材；字幕文字不参与哈希。字幕开关只影响合成，切换时已有素材全部复用、不重新计费。明确重做创建新记录。素材路径 `video-studio/clips/<generationId>/<clipId>.mp4`，不绑定渲染 attempt。
- 原生声音：`clipAudio` 为 true 时快照写入 `audio: true`；所选视频模型必须声明支持原生声音，否则提交前返回 400。关闭时快照不写 `audio` 字段，旧素材哈希不变、继续复用。
- 首版视频适配器使用阿里云百炼 DashScope Wan：有首帧与参考图时把首帧按参考图发送，保持提示词中「图1、图2…」编号一致；参考图超过模型上限时按「首帧、出场角色设定图、补充参考图」顺序保留前 N 张。宽高比超出模型范围的配图仍由 `clips/clip-image-fitter` 居中补白边（ffmpeg）后写入 `video-studio/clip-inputs/<generationId>/<原图 sha256>`。短于 2 秒的镜头生成 2 秒再裁切，其他小数时长向上取整，每段不超过 45 秒且不超过模型声明的最大时长。
- 合成（`compose/`）：按投放比例输出 720x1280 / 1280x720 / 720x720、30fps；每个片段等比缩小后补黑边，不足时用末帧补齐、超出时裁到镜头时长，整段素材（`WHOLE_VIDEO_SHOT_INDEX`）铺满全片、字幕仍按镜头时间段切换。开启声音时逐片段保留原声（ffprobe 检测不到音轨的片段补静音并记警告），关闭时整片为静音 AAC 音轨。开启字幕烧录时用 `drawtext` 叠加在画面下方，关闭时不生成字幕滤镜与文本文件、也不需要字体；不加水印。镜头生成失败则渲染失败，不用静态图回退。
- 结果未知时在 ComfyUI 核对原任务；history 为实例内历史，清理或重启可能使自动恢复失效。厂商 task id 仅在工作流输出可取得时保存。

验证：单测覆盖响应丢失、恢复、下载失败耗尽、显式重做与跨渲染复用；`RUN_CLIP_RENDER_SMOKE=1` 可运行 `clip-compose.smoke.spec.ts`（有声 / 静音两种输出），以本地素材检查，不提交云任务。

### OSS 存储归属

所有参考图片、设定图、抽帧、分析视频、镜头素材与成片均通过 `STORAGE_PORT` 读写；选择 `oss` 后业务模块与媒体 HTTP 接口无需改变。新工作流只返回结果链接，由 KnowFrame 下载保存；v1 请求快照仍可恢复，升级不改变旧镜头复用规则。现有本地媒体迁移见 [存储说明](../../integrations/storage/README.md)。
