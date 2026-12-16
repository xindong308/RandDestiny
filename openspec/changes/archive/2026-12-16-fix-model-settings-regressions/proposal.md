# Proposal

## Why

上一轮「模型设置统一改造」引入了若干可确证的缺陷，其中两个会让功能直接不可用：DashScope 图像模型在没有任何参考图时把文生图请求体发到多模态端点（必然 400）；迁移把百炼的文本模型端点写成厂商根地址，丢失 `compatible-mode/v1` 前缀（升级后脚本与分析请求 404）。此外还有旧视频快照挡住已下载素材复用、模型无法编辑、弹窗状态错位、运行时缓存不刷新、模型列表地址重复拼接等回归。

## What Changes

- **图像协议分流**：DashScope 图像按有无参考图选择端点与请求体（无图走文生图规范，有图走多模态），异步任务头由调用方显式传入，不再靠 URL 字符串嗅探。
- **迁移修正**：修正现有迁移对百炼文本模型的端点推断（写到 `compatible-mode/v1`）；模型为空但仍有 providers 时也要清理旧结构；连接缺少 `baseUrl` 按「引用缺失连接」丢弃；`down` 执行前输出不可逆告警。另新增一条修正迁移，修复已经升级过的库中的同类端点。
- **旧视频快照**：恢复镜头时先复用已下载素材（`storageKey`），再解析快照；旧快照给出可读的「需重新生成」提示，不再卡住。
- **模型可编辑**：模型列表新增「编辑」，复用自定义模型弹窗；模型标识不可改，密钥留空沿用；统一列表与表单对「密钥是否可用」的判定。
- **弹窗状态**：关闭时销毁表单；重置后显式写回空白模板，避免残留上一次的类型与能力字段；拉取列表失败展示后端返回的原因，地址为空或非法时给出提示。
- **运行时缓存**：同步读取不再无限期使用启动时的配置（校验 TTL），保存后的失效改为「标记过期并保留旧值」，避免同进程任务拿到空配置并报「未配置」。
- **端点工具**：`/compatible-mode/v1` 基址不再重复拼接；图像编辑地址无法从生成地址推导时退回厂商根地址的 `/images/edits`。
- **密钥复用收窄**：探测与拉取只在 `endpoint`/`apiFormat`/`endpointMode` 与已保存条目一致时才注入已保存密钥，避免把密钥发往请求体里的任意地址。
- **契约松弛**：`editModel` 的空字符串在运行时归一为 `null`（仍不写空模型名）。
- **版本冲突**：409 时不再自动刷新丢弃未保存编辑，改为提示并提供「重新加载」入口。

- `packages/shared` 契约变更：无新增字段或接口结构变更；仅复用现有 schema，`editModel` 的归一在服务端运行时处理。
- 数据库迁移：需要。修正现有迁移脚本，并新增一条针对「已执行过旧迁移的库」的端点修正迁移。
- 对现有规格的影响：修改 `model-settings` 的「统一模型目录：条目自带端点与密钥」（补充可编辑与标识不可改）、「模型的 API 格式与请求地址」（补充分类型端点与 DashScope 图像分流）、「已有配置迁移为逐模型条目」（补充百炼文本端点与清理规则）。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `model-settings`: 端点解析按格式分流、迁移保留百炼兼容模式端点、已保存模型可编辑且标识不可改。

## Impact

- 接入层：`integrations/model-endpoint.ts`、`image-gen/adapters/cloud-image.adapter.ts`、`video-gen/adapters/dashscope-video.adapter.ts`、`model-connection.probe.ts`、`model-list.probe.ts`。
- 业务模块：`modules/video/settings/model-settings.service.ts`、`model-runtime-config.service.ts`；`modules/video/clips/video-clip-job.service.ts`。
- 迁移：`migrations/1798600000000-UnifyModelEndpoints.ts` 修正 + 新增一条端点修正迁移。
- 前端：`features/model-settings` 的弹窗、列表卡片、面板与 API hooks。
- 测试：上述文件的单测补充无参考图 DashScope 图像、迁移百炼文本端点、旧快照复用、缓存 TTL、端点拼接与弹窗重置用例。
