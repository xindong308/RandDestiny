# Tasks

## 1. 镜头提交结果未知的人工处置

- [x] 1.1 新增 `POST /video-generations/:id/clips/:clipId/abandon`：仅允许 `unknown` 或超时停在 `submitting` 的素材，条件更新为 `failed` 并写入说明，返回最新素材集合；Swagger 注解与共享 schema（复用既有结构）齐备
- [x] 1.2 轮询回报保留已有失败原因（`error: state.error ?? clip.error`）；验证 `video-clips.spec.ts` 覆盖未知状态保留原因与处置后重做

## 2. 设定图按提交时的模型执行

- [x] 2.1 `ProductViewJobData` 带 `modelId`，`submit()` 落库与投递时写入；`ImageGenPort.generateCharacterSheet` 增加 `modelId`，`CloudImageGenAdapter` 按标识解析配置，取不到时报「提交时的图像模型已被删除」
- [x] 2.2 `ModelRuntimeConfig` 新增按标识取图像模型的方法；验证 `product-view.service.spec.ts`、`cloud-image.adapter.spec.ts` 覆盖「执行期间切换默认模型不影响本轮」

## 3. 运行时配置缓存代次

- [x] 3.1 `invalidate()` 递增代次并清空缓存；`record()` 写回前校验代次，不一致时丢弃在途结果；验证 `model-runtime-config.spec.ts` 覆盖「读取在途时保存」

## 4. DASHScope 图像响应兼容

- [x] 4.1 `DashScopeMultimodalSchema` 的 `choices` 改为可选，解析顺序为同步图片 → `task_id` 轮询 → 可读错误；验证 `cloud-image.adapter.spec.ts` 覆盖两种形态与不可识别响应

## 5. 前端交互修正

- [x] 5.1 发布弹窗投放位置改为单选（`Radio.Group`），提示「未选择投放位置」的中文文案；验证 `video-publication.test.ts`
- [x] 5.2 模型弹窗「拉取列表」在留空密钥且已保存时带上 `modelId`，与「测试连接」一致；验证 `model-settings-form.test.ts` 或组件测试
- [x] 5.3 逐角色生成只让该角色卡片显示生成中；`spec.model` 为空时省略 `clipModel`；发布列表在 `renderId` 变化时重置页码；验证 `product-views.test.ts` 与相关页面测试

## 6. 设定图角色收敛与就绪判定

- [x] 6.1 `selectView` 与 mapper 只保留当前脚本中的角色；`targetsOf` 与 `confirm` 的已就绪判定改为「选用记录存在且 succeeded」；验证 `product-view.service.spec.ts` 覆盖旧角色与脏数据两种情况

## 7. 文档与全量校验

- [x] 7.1 更新 `apps/server/src/modules/video/README.md`（未知提交的处置接口、设定图模型定格）与 `apps/server/src/integrations/README.md`（响应形态兼容）
- [x] 7.2 在仓库根目录依次运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，确认全部通过且无新增跳过用例
