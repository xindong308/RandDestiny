# Design

## Context

见 proposal.md 的 Why。缺陷集中在上一轮改造新引入的边界：端点解析被统一成「一个地址 + 有无参考图同一协议」、迁移按模型类型一刀切推断端点、运行时缓存只在异步路径刷新、前端弹窗状态与表单不同源。以下决策都基于对现有实现的通读（`integrations/model-endpoint.ts`、`image-gen/adapters/cloud-image.adapter.ts`、`video-gen/adapters/dashscope-video.adapter.ts`、`modules/video/settings/*`、`modules/video/clips/video-clip-job.service.ts`、`features/model-settings/*`、`migrations/1798600000000-UnifyModelEndpoints.ts`）。

## Goals / Non-Goals

**Goals:**

- 让 DashScope 图像在没有参考图时可用；让升级后的百炼文本模型仍指向兼容模式端点。
- 旧视频快照不再挡住已下载素材复用，失败原因可读。
- 已保存模型可改地址、能力与密钥，标识保持不变。
- 弹窗、缓存、端点拼接、密钥复用与冲突提示的行为可预测。

**Non-Goals:**

- 不改 `packages/shared` 的字段与接口结构，不加 v2。
- 不支持旧视频协议（comfyui 等）的恢复；旧快照只做可读失败与素材复用。
- 不为「一个模型两套编辑地址」新增字段；编辑地址仍由图像生成地址推导。
- 不做多用户与鉴权。

## Decisions

1. **DashScope 图像按有无参考图分流端点与请求体**
   - `model-endpoint.ts` 增加 `imageText2ImageUrl(config)`：DashScope 图像返回 `{root}/api/v1/services/aigc/text2image/image-synthesis`，OpenAI 图像返回生成地址本身。
   - `cloud-image.adapter` 无图分支用文生图地址与 `input.prompt` 请求体；有图分支继续用 `modelRequestUrl` 的多模态地址与 `messages` 请求体。
   - `requestJson` 的异步头改为显式 `asyncTask` 参数，删除 URL 字符串嗅探。
   - 备选：拆成两个 API 格式。会让用户为同一模型配两次，排除。

2. **迁移双管齐下：修正旧迁移 + 新增修正迁移**
   - `1798600000000` 中 `apiFormatOf` 对百炼文本模型写 `endpoint: ${baseUrl}/compatible-mode/v1`；已有 `providers` 但 `models` 为空时也执行清理；`baseUrl` 为空按「引用缺失连接」丢弃；`down` 前输出不可逆告警。
   - 新增 `1798700000000-RestoreDashscopeChatEndpoint`：找出 `apiFormat = 'openai-chat-completions'` 且主机为 `dashscope.aliyuncs.com`、路径不以 `/compatible-mode/v1` 结尾的条目，追加 `/compatible-mode/v1`；幂等，可重复执行。
   - 理由：`1798600000000` 已在本地库执行过，只改旧脚本救不了已升级的库。

3. **旧视频快照：先复用素材，再解析快照**
   - `video-clip-job.service.execute()` 先判断 `clip.storageKey` 并直接按已有素材完成，不再经过快照解析；没有素材时才解析快照，失败提示「快照来自旧版本，请重新生成镜头」。
   - 备选：放宽 `VideoGenRequestSchema` 兼容旧 provider。旧 provider 已无适配器，伪造字段只会把问题推到轮询阶段，排除。

4. **模型编辑复用同一个弹窗**
   - `AddModelModal` 增加 `mode: 'create' | 'edit'` 与 `initial?: ModelFormValues`；编辑时模型标识只读、密钥留空表示沿用、`hasSavedKey` 来自视图。
   - `ModelCatalogCard` 操作列增加「编辑」，通过 `editing` 状态传入初始值。
   - 列表与表单统一使用同一套「密钥是否可用」判定（`apiKey` 已填，或 `hasSavedKey` 且未勾选清空）。

5. **弹窗状态以打开为准重置**
   - Modal 增加 `destroyOnHidden`；`useEffect` 在 `open` 变为 true 时按 `mode` 生成初始值，`setDraft(initial)` 并 `form.setFieldsValue(initial)`；`reset` 同样写回空白模板，彻底避免「draft 与表单不同源」。
   - 备选：只加 `destroyOnHidden`。组件卸载重建能解决残留，但 `reset` 按钮仍依赖 `initialValues`，语义不清，两处一起改。

6. **运行时缓存改为 stale-while-revalidate**
   - `peek()` 检查 `expiresAt`：过期时返回旧值并触发一次后台 `record()` 刷新；`invalidate()` 只把过期时间置为 0，不清空记录。
   - 效果：同步读取不再无限期使用启动配置，也不会在保存后瞬间返回 null 让任务误报「未配置」；代价是保存后最多一次读取（约 1 秒内）仍用旧值，与「保存后立即生效」的现有量级一致。

7. **端点工具修正**
   - `KNOWN_SUFFIXES` 增加 `/compatible-mode/v1`，`modelListUrl` 先判断根地址是否已含该前缀。
   - `imageEditUrl` 无法从生成地址替换时，用生成地址的 origin 拼 `/images/edits`，并修正函数注释与测试；这一局限（自定义网关挂在子路径）记录在风险中。

8. **密钥复用收窄**
   - `withSavedKey` 只在 `apiFormat`、`endpointMode`、`endpoint` 与已保存条目完全一致时注入已保存密钥，否则按无密钥探测。

9. **契约松弛与提示修正**
   - `imageConfigOf` 把 `editModel` 的空串归一为 `null`。
   - 拉取列表失败时前端展示后端 `message`；地址为空或非法时提示先填地址。
   - 保存 409 时不再自动刷新丢弃编辑：提示冲突并在面板提供「重新加载」按钮。

## Risks / Trade-offs

- [修正迁移只处理百炼主机] 自建代理转发百炼的库仍需手工改地址 → 迁移文档与错误提示写明兼容模式地址示例。
- [缓存过期后仍用旧值一次] 保存后极短窗口内新任务可能用旧端点 → 与现有 1 秒 TTL 语义一致，且避免误报未配置。
- [图像编辑地址按 origin 推导] 自定义网关挂在子路径时编辑可能 404 → 错误信息提示把请求地址填成基址或 `/images/generations`；后续如有需要再引入独立编辑地址字段。
- [编辑入口不允许改模型标识] 历史任务记录的标识保持稳定，用户要换标识只能删除重建 → 与「标识用于任务记录」的既有约束一致。

## Migration Plan

1. 先改接入层与端点工具，再改迁移（含新增修正迁移），最后改前端与测试。
2. 本地依次执行 `migration:run`，确认修正迁移幂等（重复执行无变化）。
3. 回滚：代码回滚需配合迁移前备份；新增修正迁移的 `down` 只移除追加的兼容模式前缀。
