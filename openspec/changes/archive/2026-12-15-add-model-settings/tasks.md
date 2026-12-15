# Tasks

## 1. 契约层（packages/shared）

- [x] 1.1 新增模型设置枚举与常量（环节、引擎、来源、镜头模型条目、自定义模型状态），并补充 `__test__` 用例验证枚举取值唯一、默认值完整；`pnpm --filter @knowframe/shared test` 通过
- [x] 1.2 新增 `ModelSettingsSchema`、`UpdateModelSettingsRequestSchema`、`ModelConnectionTestRequestSchema`，校验引擎取值、URL 协议、模型标识格式与目录唯一性；测试覆盖合法与非法样例（含重复标识、非 http 地址、缺模型名）
- [x] 1.3 把镜头模型改为「内置常量 + 标识格式校验」：导出 `BUILTIN_VIDEO_CLIP_MODELS`，`RenderVideoRequestSchema.clipModel` 只校验格式；测试覆盖内置值通过、非法格式被拒
- [x] 1.4 扩展 `VideoStudioMetaSchema`，增加各环节生效值与来源、可选引擎列表、镜头模型目录（含支持画质与默认项）；shared 测试同步更新并全绿

## 2. 数据库与持久化

- [x] 2.1 新增 `app_settings` 实体（固定主键、`payload` jsonb、`version`、`updated_at`），每列写中文 `comment`；`pnpm --filter @knowframe/server typecheck` 通过
- [x] 2.2 生成迁移并人工检查：只包含 `CREATE TABLE app_settings` 与注释，不误删既有外键、不修改其他表；执行迁移后 `\d app_settings` 结构正确
- [x] 2.3 实现配置仓储（读取、空表时按环境变量幂等播种、带 `version` 的乐观锁保存），单元测试覆盖「首次读取播种」「版本不一致返回冲突」「损坏 JSON 回退默认」

## 3. 运行时解析与接入层

- [x] 3.1 实现分层解析器 `ModelRuntimeConfig`：按数据库 → 环境变量 → 默认逐项解析并返回来源，带 1 秒 TTL 缓存与保存时失效；单元测试覆盖三种来源与缓存失效
- [x] 3.2 改造 Agent 模块：不再在构造时固化引擎，改为每次调用按能力解析；单元测试验证「修改配置后下一次调用使用新引擎」
- [x] 3.3 新增 OpenAI 兼容适配器与按能力分派的组合适配器：脚本与分析在自定义模型启用时走该适配器，设定图仍走原引擎；测试覆盖分派规则、返回结构校验失败、超时与不可重试错误
- [x] 3.4 改造镜头生成适配器，默认模型与画质从配置目录读取；测试覆盖「目录默认值生效」「配置缺失回退环境变量」

## 4. 接口与校验

- [x] 4.1 新增 `GET /api/v1/model-settings`（密钥掩码、末四位、来源标记）与 `PUT /api/v1/model-settings`（版本不一致 409、密钥留空沿用原值），Service 单元测试覆盖掩码与并发保存
- [x] 4.2 新增 `POST /api/v1/model-settings/test`：三类目标探测、8 秒超时、只测请求体不写库；测试用假 HTTP 服务覆盖成功、鉴权失败、超时
- [x] 4.3 渲染提交时校验模型标识在目录中且所选画质被支持，不满足返回 400；单元测试覆盖两种非法组合
- [x] 4.4 `GET /api/v1/video-studio/meta` 返回各环节生效值与来源、可选引擎与镜头模型目录；单元测试断言来源字段
- [x] 4.5 为新增控制器与 DTO 补充 Swagger 注解，并更新 `apps/server/.env.example` 与 `integrations/README.md`，确认文档描述的变量与实际校验一致

## 5. 前端

- [x] 5.1 新增 `features/model-settings/api/model-settings.api.ts` 与 Query hooks（读取、保存、测试连接），保存成功后失效相关缓存；纯函数测试覆盖表单值与请求体转换
- [x] 5.2 新增模型设置页：三个环节的引擎选择、自定义模型表单、镜头模型目录增删、密钥留空沿用提示、每项的来源标记与「测试连接」按钮；组件测试覆盖校验失败提示与保存成功回显
- [x] 5.3 注册 `/settings/models` 路由与侧边导航入口，刷新与深链接可直达；手工验证导航与刷新
- [x] 5.4 渲染面板模型选项改为读 `meta` 中的目录，删除前端写死的模型常量；更新 `apps/web/README.md` 并跑前端测试

## 6. 集成验证

- [x] 6.1 端到端验证：改脚本引擎并保存 → 不重启后端 → 提交脚本任务，确认任务记录的引擎为新值、`meta` 来源为「数据库」
- [x] 6.2 端到端验证：新增自定义镜头模型 → 渲染面板出现该选项 → 选择不支持的画质被 400 拒绝 → 删除该条目后选项消失而历史素材仍显示其标识
- [x] 6.3 更新根 `README.md` 与 `apps/server/src/modules/video/README.md`，补模型设置页、配置回退链与新接口说明
- [x] 6.4 在仓库根目录跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`

## Workflow follow-up

- 评审通过后运行 `openspec archive add-model-settings`，把增量并入 `openspec/specs/`。
