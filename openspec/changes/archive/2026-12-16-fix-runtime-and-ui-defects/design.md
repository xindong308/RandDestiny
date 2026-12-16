# Design

## Context

排查得到的缺陷都已定位到具体代码：镜头提交结果未知后（`video-clip-job.service.ts:166-187`）素材既不在可重做状态，也没有处置入口（`video-clip.service.ts` 的 `validateRender` 只允许 `succeeded/failed`）；图像适配器用 `currentProductViewModel()` 读运行时默认值（`cloud-image.adapter.ts`），不按提交时的模型；`ModelRuntimeConfig.invalidate()` 只把 TTL 置零，在途 `loading` 仍会把旧结果写回缓存；发布弹窗用 `Checkbox.Group` 提交数组给只接受单个 `placement` 的接口；模型弹窗的 `fetchModels` 不带 `modelId`，后端无法复用已保存密钥；`isCharacterGenerating` 把整轮 `set.running` 当成单角色生成状态。

## Goals / Non-Goals

**Goals**

- 把「提交结果未知」从单向死路变为可人工收尾的状态。
- 已提交任务的模型在提交时定格，执行期间不再受配置切换影响。
- 保存配置后，同步与异步读取都立即看到新值。
- 前端控件语义与接口契约一致，错误提示可读。

**Non-Goals**

- 不改变付费提交「不自动重试」的既有约束。
- 不新增投放位置批量登记能力。
- 不改共享 schema 的既有字段语义，不新增数据库迁移。

## Decisions

1. **未知提交的人工处置接口**
   - 新增 `POST /api/v1/video-generations/:id/clips/:clipId/abandon`，语义是「确认外部没有产出」：仅当素材处于 `unknown` 或长时间停在 `submitting` 时允许，条件更新为 `failed` 并把说明写入 `error`，返回最新的素材集合。
   - 前端在素材卡片上提供「确认未生成」按钮，二次确认文案说明可能仍会被厂商计费；标记失败后沿用既有「重新生成」。
   - 备选：超时自动回退 `pending` 重提。会重复计费，与「付费提交不自动重试」冲突，排除。

2. **图像模型按提交时定格**
   - `ProductViewJobData` 增加 `modelId`，`submit()` 校验通过后把模型标识写进任务数据与该轮 pending 记录（`engine` 已在行上，但模型标识需要显式字段时才落库）。
   - `ImageGenPort.generateCharacterSheet` 入参增加 `modelId`；适配器通过运行时配置按标识取配置（新增 `productViewModel(modelId?: string)`），取不到时报「提交时的图像模型已被删除」。
   - 备选：整个配置快照塞进队列。会把密钥写入队列载荷，排除。

3. **缓存代次（epoch）**
   - `ModelRuntimeConfig` 增加 `epoch`：`invalidate()` 递增代次并清空 `cached`；`record()` 的写回带代次校验，代次不一致时不写缓存。
   - `peek()` 仍保留旧值兜底，但保存后 `cached` 已清空，会触发一次同步等待式加载（`currentProductViewModel` 改为调用 `record()` 的同步快照不可行，故让适配器统一走异步 `productViewModel()`，并在任务入口解析）。

4. **发布投放位置单选**
   - 弹窗改用 `Radio.Group`；`initialValues` 取第一个可用位置；不改接口契约。后端在请求体为数组时返回 400 校验错误（zod 已保证），提示改为中文可读文案。
   - 备选：前端多选后依次提交。部分失败时的提示与幂等成本更高，排除。

5. **拉取列表复用已保存密钥**
   - `fetchModels` 与 `handleTest` 共用同一判定：`hasSavedKey && !apiKey.trim() && !clearApiKey` 时带上 `modelId`；端点被改动时由后端拒绝复用并返回可读原因（与测试连接一致）。

6. **设定图与脚本角色收敛**
   - `selectView` 写入前校验角色仍在 `generation.characters` 中；mapper 只映射当前角色；`targetsOf` 与 `confirm` 的「已就绪」改为「选用 id 存在且对应记录为 succeeded」。
   - 备选：脚本重写时取消进行中的设定图任务。需要跨队列协调，收益低，先用读取侧收敛。

7. **DashScope 多模态响应兼容**
   - 把 `choices` 改为可选，解析顺序为「同步图片 → `task_id` 轮询 → 可读解析错误」，避免异步任务态被判结构错误。

8. **UI 细节**
   - `isCharacterGenerating` 只看该角色 `latest` 的 PENDING/RUNNING；整轮进度仍用 `set.running` 的顶部提示。
   - `buildClipRenderFields` 在 `spec.model` 为空时省略 `clipModel`。
   - 发布列表在 `renderId` 变化时把页码重置为 1。

## Risks / Trade-offs

- [新增处置接口被误用来规避计费] → 仅允许 `unknown`/超时 `submitting`，写入说明，并在文档说明重提可能重复计费。
- [模型定格后用户改了密钥] → 密钥仍走运行时读取，只有模型标识与能力断言被定格；密钥变更仍立即生效。
- [缓存清空导致首次读取变慢] → 仅保存时发生一次，且失败时回落空配置，不阻断请求。
- [响应兼容放宽后掩盖真实格式错误] → 两种形态都不匹配时仍返回可读解析错误并保留任务标识。

## Migration Plan

1. 先做后端状态处置接口与轮询回报（可独立验证）。
2. 再做模型定格与缓存代次（涉及接入层与队列载荷，需回归设定图与镜头两条链路）。
3. 最后做前端四处交互修正与文档。

无数据库迁移；回滚按同样顺序反向进行，`modelId` 缺失时适配器退回默认模型并记录警告。
