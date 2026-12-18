# KnowFrame

KnowFrame 是面向短剧与个人短片创作的 AI 视频制作平台：可以提交一份创作想法，也可以直接上传自己写好的剧本——Agent 按想法创作剧情，或把剧本原样分镜化（不改剧情台词），产出带分镜、场景、出场角色与台词的脚本；bot 校验后逐角色生成角色设定图，经人工确认再交给云端视频模型生成镜头，最后由 FFmpeg 合成单条 3–5 分钟成片；成片人工发布到平台后登记链接并填报数据。另有视频分析：把参考或竞品视频拆解成剧本、运镜与产品维度，作为创作参考。

平台面向单用户、在本机使用，不做登录与账号体系。整体由 **React（Ant Design）前端 + NestJS（TypeORM、BullMQ）后端 + TypeScript** 构成，数据存 PostgreSQL，异步任务走 BullMQ + Redis，媒体文件经存储接口落到本地目录或对象存储。文本、图像与视频模型、bot 校验（Rakazo）、视频下载等外部能力不写死在业务代码里，统一**以接口的形式接入**；模型只使用云端服务，每个模型的 API 格式、请求地址与独立 API key 都在界面配置。

## 核心能力

- **短剧脚本**：两种创作路径——提交创作想法并（可选）选择短剧题材（`VIDEO_DRAMA_GENRES`，8 个题材预设，含固定剧情节拍与建议时长区间），或直接上传自备剧本（粘贴或导入 txt/md，Agent 只做分镜化，严格保留剧情、台词与人设）。Agent 产出分镜（场景、出场角色、台词、时长）、成片提示词与负面提示词、发布文案、推荐 Hashtag（3–6 个）与创作依据。成片时长默认 180 秒、上限 300 秒，画幅横竖屏任选，云端视频模型单个镜头不超过 45 秒（具体上限由模型能力声明）；单条成片，不做连集。
- **bot 校验与定向优化**：脚本与视频分析都交给 bot（Rakazo）生成评分表（结论、分数、各维度评分、问题列表与总结）；可以按意见重写整稿，也可以只对选中的镜头做剧本或运镜定向优化，保留时间轴与已合成的成片。
- **角色设定图与人物一致性**：脚本里的剧情角色（最多 6 个）各生成一张外观设定图（同一张横向画布上从左到右画出正面、侧面、背面），可重新生成、上传替换、回选历史版本，人工确认后才能生成镜头；镜头生成按分镜的出场角色带对应设定图。
- **镜头生成**：经云端视频模型（首版接入阿里云百炼 DashScope Wan）逐镜头或整段生成，画质、单次最大时长、参考图数量、首帧与原生声音能力由视频模型条目声明；逐镜头生成前可为每个分镜准备最多 3 张参考类图片——首帧最多 1 张、参考图若干（上传或图像模型生成）。内容与规格相同的素材复用已有结果，不重复计费。
- **模型设置**：`/settings/models` 以「模型列表 → 环节默认模型」组织。每个模型条目自带 API 格式（OpenAI Chat Completions、OpenAI Images、DashScope 原生图像/异步视频）、请求地址（完整 URL 或基址）、独立 API key 与厂商模型 ID，按文本、图像、视频三类分别用于脚本、视频分析、角色设定图、分镜参考图与镜头生成；目录不包含任何内置模型，未配置时任务返回可读错误，支持按条目测试与拉取厂商模型列表。
- **成片合成与评分**：按画幅合成镜头、叠加独立字幕轨、保留原声或输出静音，失败可修改后重试；成片可上传与预览，评分通过 `/video-ratings` 接口提交（开头吸引力、内容与脚本、画面与字幕、配音与声音、节奏与时长五个维度）并可汇总。
- **发布登记与数据填报**：成片手动发布到抖音等平台后登记视频链接（同一成片同一投放位置一条记录），再人工填报播放、点赞、评论、分享、收藏、涨粉、平均观看时长与完播率，服务端计算互动率并保存每次填报的趋势快照。
- **视频分析**：上传参考 / 竞品视频或填写视频链接（服务端用 yt-dlp 下载），按镜头抽取关键帧交给 Agent 拆解剧本、运镜、产品三个主维度，并按需分析视听包装、节奏剪辑、人物出镜、爆款因素等补充维度，bot 校验后给出评分表。

## 系统分层

本地开发使用 `pnpm dev`，同一工作区只启动一组服务。后端开发产物位于 `apps/server/.dev/dist`，与生产构建的 `apps/server/dist` 隔离，构建不会删除运行中的开发入口。

```mermaid
flowchart TB
  subgraph WEB["apps/web｜React 前端"]
    W[短剧工作室 · 生成视频 · 视频剪辑 · 视频分析]
  end

  subgraph SERVER["apps/server｜NestJS 后端"]
    API[REST API /api/v1 + OpenAPI 文档]
    WORKER[BullMQ worker 进程]
    subgraph MOD["业务模块 modules/video"]
      M1[studio 脚本与生成任务]
      M2[views 角色设定图]
      M3[clips 镜头素材]
      M4[compose 成片合成]
      M5[publish 发布登记与数据]
      M6[analysis 视频分析]
    end
    subgraph INT["接入层 integrations/（接口 + 适配器）"]
      P1[agent]
      P2[reviewer]
      P3[video-gen]
      P4[storage]
      P5[video-download]
    end
    API --> MOD
    WORKER --> MOD
    MOD --> INT
  end

  EXT[外部服务：OpenAI 兼容文本模型 / DashScope 图像与视频模型 / Rakazo bot / yt-dlp]
  PG[(PostgreSQL)]
  REDIS[(Redis)]
  MEDIA[媒体存储：本地目录 / 阿里云 OSS]
  SHARED[packages/shared｜前后端共享类型与 Zod schema]

  W -- HTTP --> API
  API --> PG
  API --> REDIS
  WORKER --> PG
  WORKER --> REDIS
  INT -- HTTP / SDK --> EXT
  INT --> MEDIA
  WEB -.-> SHARED
  SERVER -.-> SHARED
```

## 业务流程

```mermaid
flowchart TB
  subgraph VD["短剧制作（modules/video）"]
    V0[提交创作想法或自备剧本 + 画面风格 / 时长 / 画幅] --> V1[Agent 写脚本：分镜、场景、出场角色、台词、发布文案、Hashtag、创作依据]
    V1 --> V2[bot 校验脚本 → 可按意见重写或定向优化]
    V2 --> V3[逐角色生成角色设定图 · 人工确认]
    V3 --> V4[云端视频模型生成镜头]
    V4 --> V5[FFmpeg 合成成片 · 成片评分]
    V5 --> V6[人工发布并登记链接 · 填报平台数据]
  end

  subgraph VA["视频分析（modules/video）"]
    A0[上传视频 / 按链接下载] --> A1[按镜头抽取关键帧] --> A2[Agent 拆解：剧本、运镜、产品与补充维度] --> A3[bot 校验]
  end

  V6 -. 复盘参考 .-> A0
```

## 模块划分

### 后端业务模块（`apps/server/src/modules/video`）

平台只有一个业务模块 `video`，按制作环节分成子目录：

| 子目录 | 职责 | 用到的接入能力 |
| --- | --- | --- |
| `studio/` | 生成任务：创建（创作想法或自备剧本、参考图、时长、画幅、语言、画面风格、短剧题材）、异步写脚本、整稿重写与定向优化、保存分镜与生成前审核、剪辑合成、成片上传与评分、发布文案修改、媒体读取 | `agent`、`reviewer`、`storage` |
| `clips/` | 镜头素材：生成计划（逐镜头 / 整段、参考图 / 首帧两种引导方式）、提交与恢复、按输入哈希复用、提交结果未知的人工处置（确认厂商侧未生成后重做），含超宽高比配图补边与逐镜头分镜参考图（上传 / AI 生成） | `video-gen`、`image-gen`、`storage` |
| `views/` | 角色设定图：为全部剧情角色各生成一张（按提交时的图像模型执行，角色随脚本收敛）、人工上传替换、回选历史版本、人工确认，渲染读取已确认的设定图 | `agent`、`storage` |
| `compose/` | 成片合成（`CLIP_COMPOSER`）：按时间轴裁切缩放、补边拼接、叠加字幕或输出静音，`mock` 用占位合成器，其余走 FFmpeg | `storage` |
| `publish/` | 发布登记与数据：登记链接、列表与排序、汇总、单条趋势、人工填报（无发布队列与自动同步） | 无 |
| `analysis/` | 视频分析：上传或按链接下载、抽关键帧、Agent 拆解、bot 校验、重新分析与重新校验 | `agent`、`reviewer`、`video-download`、`storage` |
| `references/` | 首帧图（每个任务一张）与参考图（最多 6 张）的上传、查询、删除与读取 | `storage` |
| `review/` | `video-review` 队列：分派脚本校验与分析校验 | `reviewer` |
| `media/` | 媒体工具：ffprobe / ffmpeg 进程调用、镜头合成参数规划、配图补边 | 无 |

### 接入层（`apps/server/src/integrations`）

每种外部能力定义一个接口（port），具体厂商或服务以适配器（adapter）实现，业务模块只依赖接口。每个接口都提供 `mock` 适配器，保证在没有接入任何外部服务时平台也能跑通。

| 能力 | 注入 token | 用途 | 适配器 |
| --- | --- | --- | --- |
| `agent` | `AGENT_PORT` | 短剧脚本编写、视频分析 | OpenAI 兼容云端文本模型；mock 仅用于测试 |
| `image-gen` | `IMAGE_GEN_PORT` | 角色三视图设定图、分镜参考图生成与编辑 | DashScope 图像模型、OpenAI 图像模型；mock 仅用于测试 |
| `reviewer` | `REVIEWER_PORT` | bot 校验，输出结构化评分表（脚本与分析各用一个 bot） | `mock`、`rakazo`（`RAKAZO_VIDEO_SCRIPT_BOT` / `RAKAZO_VIDEO_ANALYSIS_BOT`） |
| `video-gen` | `VIDEO_GEN_PORT` | 镜头生成，持久化进度与远端引用 | DashScope Wan 异步视频生成；mock 仅用于测试 |
| `storage` | `STORAGE_PORT` | 媒体与附件存储 | `mock`（进程内存）、`local`（本地目录）、`oss`（阿里云私有 Bucket） |
| `video-download` | `VIDEO_DOWNLOAD_PORT` | 按视频页链接下载待分析的视频 | `mock`（内置样例视频）、`ytdlp` |

### 前端（`apps/web`）

侧栏有短剧工作室、视频分析与模型设置三项，窄屏下通过抽屉打开；按 Ctrl / ⌘ + K 可搜索页面。已打开的页面并排缓存为页签。

界面默认暗色，顶栏右侧的按钮可在暗色与浅色之间切换；选择保存在本机 `localStorage` 的 `kf-theme` 键下，刷新后沿用，首屏由 `index.html` 的内联脚本在绘制前确定，不会闪白。

| 页面 | 路径 | 内容 |
| --- | --- | --- |
| 短剧工作室 | `/` | 三个标签页：素材与脚本（创作表单、任务历史、分镜与发布文案、脚本校验与定向优化）、成片列表（预览、上传本地视频、发布）、发布与数据（汇总卡片、记录表格与单条趋势、人工填报） |
| 生成视频 | `/video-production` | 各角色设定图的生成、上传替换、回选历史版本与确认，首帧图与参考图，分镜编辑与生成前审核，确认后生成镜头 |
| 视频剪辑 | `/video-editing` | 选择镜头素材版本、校对独立字幕轨与原声开关、提交合成并预览成片 |
| 视频分析 | `/video-analysis` | 主从布局：左侧分析记录，右侧详情（视频、分析结果与 bot 评分表）；新建时在抽屉里上传视频或填写链接 |
| 模型设置 | `/settings/models` | 模型列表（每个模型自带 API 格式、请求地址与独立密钥）、五个环节的默认模型与默认画质、「测试连接」与「拉取模型列表」 |

对应 `features/` 有三个：`video-studio`（含生成视频与视频剪辑的能力）、`video-analysis` 与 `model-settings`。

### 共享包（`packages/shared`）

前后端共用的 Zod schema、类型、枚举与常量：通用分页与 Hashtag 处理（`normalizeHashtag` / `hashtagList`）、bot 评分表（`ScorecardSubject` 只含视频分析与视频脚本）、视频工作室与生成任务、镜头、角色设定图、参考图、短剧题材、视频分析与视频发布。接口两端的数据定义只有这一份。

## 典型流程

1. 在短剧工作室的“素材与脚本”里选择创作方式：填写创作想法并（可选）挑短剧题材，或切到“我上传剧本”粘贴 / 导入自己的剧本；再填写时长、画幅、语言与画面风格，创建生成任务后由 `video-studio` 队列异步写脚本。
2. 脚本写完后自动交给 bot 初审，得到评分表与修改建议；可以带着意见重写整稿，也可以只对选中的镜头做剧本或运镜定向优化。
3. 在“生成视频”页为每个剧情角色准备设定图：可以自己上传，也可以让图像模型生成（只为缺图角色生成）；逐角色确认后，再准备首帧图与参考图、编辑分镜并提交素材、剧本与运镜审核。
4. 审核通过后确认生成镜头：`video-clips` 队列按模型设置中的视频模型逐镜头或整段生成，完成后任务停在待剪辑。
5. 在“视频剪辑”页选择镜头版本、校对字幕轨与原声，提交 FFmpeg 合成并预览成片；成片可上传、按维度评分。
6. 把成片手动发布到平台后，在“发布与数据”登记视频链接，之后每次人工填报数据都会写入一条趋势快照。
7. 需要参考素材时，在视频分析页上传视频或填写链接，分析完成后对照剧本、运镜、产品与补充维度查看可借鉴点与 bot 评分表。

## 目录结构

```text
KnowFrame/
├── AGENTS.md                       # 代码规范与协作守则
├── README.md                       # 项目描述（本文件）
├── docker-compose.yml              # 本地 PostgreSQL（pgvector 镜像）+ Redis
├── eslint.config.mjs / .prettierrc # 统一 lint 与格式化
├── apps/
│   ├── web/                        # React + Ant Design 前端
│   │   └── src/{app,pages,features,components,lib,styles}
│   └── server/                     # NestJS 后端
│       └── src/
│           ├── main.ts / worker.ts # API 进程 / 队列 worker 进程入口
│           ├── common/             # 异常、过滤器、拦截器、中间件、infra 与 health 模块
│           ├── configs/            # 环境变量、TypeORM、队列、Swagger
│           ├── integrations/       # 外部能力接口与适配器
│           ├── migrations/         # 数据库迁移
│           └── modules/video/      # 唯一业务模块：脚本、角色设定图、镜头、合成、发布、分析
└── packages/
    └── shared/                     # 前后端共享的 Zod schema、类型与枚举
```

## 技术栈

| 层 | 选型 |
| --- | --- |
| 语言 | TypeScript（strict） |
| 运行时与工程 | Node.js 22+、pnpm 10 workspace（monorepo） |
| 前端 | React 19、Vite、React Router、TanStack Query、Ant Design |
| 后端 | NestJS 11、@nestjs/swagger（OpenAPI）、@nestjs/config、@nestjs/event-emitter、@nestjs/throttler |
| 数据库 | PostgreSQL 17、TypeORM（迁移管理表结构，实体只映射 `video_*` 表） |
| 异步任务 | BullMQ + Redis（脚本、镜头、角色设定图、视频分析、bot 校验；API 与 worker 可分开部署） |
| 数据校验 | Zod 4（`packages/shared` 中定义，前后端共用；后端通过 nestjs-zod 生成 DTO） |
| 测试 | 后端 Jest；前端与共享包 Vitest |
| 媒体处理 | FFmpeg / ffprobe（镜头合成、关键帧抽取、配图补边） |
| 外部服务 | OpenAI 兼容文本模型、DashScope 图像 / 视频模型、Rakazo bot、yt-dlp、本地目录 / 阿里云 OSS |

## 快速开始

前置条件：Node.js 22+、pnpm 10、Docker。

```bash
pnpm install
pnpm db:up                                   # 启动 PostgreSQL 与 Redis
cp apps/server/.env.example apps/server/.env # 按需修改
pnpm db:migrate                              # 执行数据库迁移
pnpm dev                                     # 同时启动 shared（watch）、server、web
```

- 前端：http://localhost:5180（开发服务器把 `/api` 代理到后端）
- 后端接口：http://localhost:3100/api/v1
- 接口文档：http://localhost:3100/api/docs
- 健康检查：http://localhost:3100/api/v1/health

常用命令（在根目录执行）：

| 命令 | 作用 |
| --- | --- |
| `pnpm lint` / `pnpm format` | ESLint 检查 / Prettier 格式化 |
| `pnpm typecheck` | 全部包类型检查 |
| `pnpm test` | 全部包单元测试 |
| `pnpm build` | 构建 shared、server、web |
| `pnpm db:up` / `pnpm db:down` | 启动 / 停止本地 PostgreSQL 与 Redis |
| `pnpm db:migrate` | 执行数据库迁移 |
| `pnpm --filter @knowframe/server migration:generate src/migrations/<名称>` | 修改实体后生成迁移 |
| `pnpm --filter @knowframe/server start:worker` | 单独启动队列 worker（需先 build，并把 API 的 `API_RUN_WORKERS` 设为 false） |

### 云端模型配置

平台不再提供本机模型或内置模型。首次启动后进入「模型设置」页：

1. 用「自定义模型」添加模型：选择模型类型与 API 格式，填写请求地址（完整 URL 或基址）、该模型自己的 API key 与厂商模型 ID（可拉取列表或手填）；密钥只保存在后端，读取接口只回传末四位。
2. 图像与视频模型在高级配置中声明能力：图像模型声明参考图与编辑，视频模型声明画质、单次最大时长、参考图数量、首帧与原生声音。
3. 在「环节默认模型」中为五个环节选择默认模型与默认画质。

保存后对后续任务立即生效；未配置的环节在提交任务时返回可读错误，不会回退到 mock。mock 适配器只保留给自动化测试。

`STORAGE_PROVIDER=mock` 只把文件存在进程内存里，重启即丢失；`NODE_ENV=production` 或 `API_RUN_WORKERS=false`（API 与 worker 分进程）时启动校验失败，需要改用 `local`（共享目录）或 `oss`。

- **Rakazo（bot 校验）**：设置 `REVIEWER_PROVIDER=rakazo`、`RAKAZO_URL`、`RAKAZO_API_KEY`，并在 Rakazo 中创建两个 bot（名称见 `RAKAZO_VIDEO_SCRIPT_BOT` / `RAKAZO_VIDEO_ANALYSIS_BOT`）。
- **OSS（媒体存储）**：见下文。

详见 `apps/server/src/integrations/README.md` 与 `apps/server/src/modules/video/README.md`。

## 云端镜头生成

镜头生成经独立的 `video-clips` 队列调用 DashScope Wan 异步视频接口，首版按「创建任务 → 轮询状态 → 下载结果」执行，完成后任务停在待剪辑；用户在视频剪辑页提交后，`compose/` 的合成器才拼接镜头并按需烧录字幕。

每个镜头保存输入快照（厂商、远端模型、接口版本、画质、时长与图片哈希）、外部任务 id 与存储 key；改字幕或重新合成复用素材，只有勾选已完成或明确失败的镜头才会重新生成并计费。提交超时或无法核对原任务时进入待核对，不自动重提。参考图数量超过模型上限时按「首帧、出场角色设定图、补充参考图」的固定顺序收敛。

### KnowFrame OSS 存储

参考图片、角色设定图、镜头素材、分析视频与成片都通过统一存储接口读写，可配置 `STORAGE_PROVIDER=oss` 使用阿里云私有 Bucket。KnowFrame 长期 OSS 与 ComfyUI 临时 OSS 使用独立 Bucket，建议使用独立 RAM 用户；后端 `OSS_*` 只填写长期存储配置。新 ComfyUI 工作流只执行生成并返回结果链接，由 KnowFrame 下载保存；需要短期只读链接时，媒体接口 302 跳转到签名的 GET 地址，有效期由 `OSS_SIGNED_URL_TTL_SEC` 控制。现有本地文件可按原 key 迁移：`pnpm --filter @knowframe/server storage:migrate-oss` 先预览，确认后加 `--apply` 执行，失败可重跑。填写配置、迁移与切换步骤见 [存储接入说明](./apps/server/src/integrations/storage/README.md)。
