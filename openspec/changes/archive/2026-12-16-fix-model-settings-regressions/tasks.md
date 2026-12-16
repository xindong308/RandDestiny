# Tasks

## 1. 接入层端点与图像协议

- [x] 1.1 修正 `integrations/model-endpoint.ts`：`KNOWN_SUFFIXES` 增加 `/compatible-mode/v1` 并在 `modelListUrl` 判重，新增 `imageText2ImageUrl`，`imageEditUrl` 无法从生成地址推导时退回 origin + `/images/edits`；验证 `model-endpoint.spec.ts` 覆盖兼容模式基址、文生图地址与推导失败用例并通过
- [x] 1.2 `cloud-image.adapter` 按有无参考图分流 DashScope 文生图与多模态端点及请求体，`requestJson` 改为显式 `asyncTask` 参数并删除 URL 嗅探；验证 `cloud-image.adapter.spec.ts` 新增「无参考图的 DashScope 图像」用例并通过

## 2. 运行时缓存与密钥复用

- [x] 2.1 `ModelRuntimeConfig` 改为 stale-while-revalidate：`peek()` 校验 TTL 并在过期时后台刷新，`invalidate()` 只标记过期；验证 `model-runtime-config.spec.ts` 覆盖「保存后同步读取不返回 null」与「过期后重新查库」
- [x] 2.2 `ModelSettingsService.withSavedKey` 仅在 `apiFormat`/`endpointMode`/`endpoint` 与已保存条目一致时注入密钥；验证 `model-settings.service.spec.ts` 覆盖「地址不同不注入」
- [x] 2.3 `imageConfigOf` 把 `editModel` 空串归一为 `null`，`summary.defaultClipModel` 与 `configured` 保持一致；验证对应单测通过

## 3. 视频旧快照恢复

- [x] 3.1 `video-clip-job.service.execute()` 先按 `storageKey` 复用已下载素材再解析快照，旧快照给出「需重新生成」的可读原因；验证 `video-clips.spec.ts` 覆盖「旧快照但有素材」「旧快照且无素材」两种情况

## 4. 数据库迁移

- [x] 4.1 修正 `1798600000000-UnifyModelEndpoints.ts`：百炼文本模型端点写到 `compatible-mode/v1`、`models` 为空但有 `providers` 时清理连接、`baseUrl` 为空按缺失连接丢弃、`down` 前输出不可逆告警；验证 `unify-model-endpoints.spec.ts` 新增「百炼文本模型」「空模型清理」「缺地址丢弃」用例并通过
- [x] 4.2 新增迁移 `RestoreDashscopeChatEndpoint`：把主机为 `dashscope.aliyuncs.com` 且路径缺 `/compatible-mode/v1` 的文本模型地址补齐，幂等；人工检查只改 JSONB payload、`down` 只移除追加前缀；验证本地连续执行两次 `migration:run` / `migration:revert` 结果一致

## 5. 前端模型设置

- [x] 5.1 `AddModelModal` 增加编辑模式（标识只读、密钥留空沿用）与打开时重置（`destroyOnHidden` + `useEffect` 写入初始值，`重置` 写回空白模板）；验证 `pnpm --filter @knowframe/web typecheck` 通过
- [x] 5.2 模型列表增加「编辑」入口并统一密钥可用判定；拉取列表失败展示后端原因、地址为空或非法时提示；验证 `model-settings-form.test.ts` 与相关用例通过
- [x] 5.3 保存 409 不再自动刷新丢弃编辑：提示冲突并在面板提供「重新加载」；验证 `model-settings.api.test.ts` 覆盖不再触发详情刷新、面板重建逻辑

## 6. 全量校验

- [x] 6.1 在仓库根目录依次运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，确认全部通过且无新增跳过用例

## Workflow follow-up

- 评审通过后归档本变更。
