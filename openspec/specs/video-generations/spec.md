# video-generations Specification

## Purpose

定义短剧生成任务的创建、查询与生命周期推进：用户可以用创作想法配短剧题材，也可以直接提交自备剧本，系统据此异步产出脚本、镜头素材与成片。本规格约束输入字段的必填与互斥关系、成片参数范围、任务状态机，以及并发提交时的唯一性。

## Requirements

### Requirement: 创作输入至少提供一项

创建生成任务时，创作想法（`inputText`）、自备剧本（`userScript`）与参考图片（`image`）三者至少提供一项，否则请求 SHALL 被拒绝并返回校验错误。

#### Scenario: 三项输入全空
- **WHEN** 客户端提交创建请求，`inputText`、`userScript` 均为空或未提供，且没有上传参考图片
- **THEN** 系统返回 400，错误码为 `VALIDATION_FAILED`，提示创作想法、剧本和图片至少提供一项

#### Scenario: 只上传参考图片
- **WHEN** 客户端只上传一张 PNG 参考图片，不提供创作想法与剧本
- **THEN** 系统接受请求，返回 202，参考图片作为首帧参考参与脚本生成

### Requirement: 自备剧本与短剧题材互斥

`userScript` 与 `genreId` 互斥。两者同时出现时请求 SHALL 被拒绝，因为剧本已确定剧情结构，题材预设会与其冲突。

#### Scenario: 同时提交剧本与题材
- **WHEN** 客户端提交 `userScript` 为一段剧本，同时提交 `genreId` 为 `comedy_skit`
- **THEN** 系统返回 400 校验错误，不创建任务

#### Scenario: 只提交短剧题材选项而不选题材
- **WHEN** 客户端提交 `mood` 为 `humor`，但没有提交 `genreId` 也没有提交 `userScript`
- **THEN** 系统返回 400 校验错误

#### Scenario: 自备剧本超长
- **WHEN** 客户端提交的 `userScript` 超过 20000 字
- **THEN** 系统返回 400 校验错误

### Requirement: 成片画幅必须由用户选择

`aspectRatio` 为必填字段，取值为 `9:16`、`16:9`、`1:1` 之一，系统 SHALL NOT 提供默认画幅，因为横屏与竖屏面向不同的成片用途。

#### Scenario: 未提供画幅
- **WHEN** 客户端提交创建请求但不包含 `aspectRatio`
- **THEN** 系统返回 400 校验错误，任务不被创建

#### Scenario: 提供未知画幅
- **WHEN** 客户端提交 `aspectRatio` 为 `4:3`
- **THEN** 系统返回 400 校验错误

### Requirement: 成片时长范围与默认值

`durationSec` 取值 SHALL 在 2–300 秒之间，未提供时使用默认值 180 秒。前端预置的常用时长选项为 15、30、45、60、90、120、180、240、300 秒。

#### Scenario: 未提供时长
- **WHEN** 客户端提交创建请求但不包含 `durationSec`
- **THEN** 系统按 180 秒创建任务

#### Scenario: 时长超出上限
- **WHEN** 客户端提交 `durationSec` 为 301
- **THEN** 系统返回 400 校验错误

### Requirement: 短剧题材选项按预设补全

提交 `genreId` 时，未填写的 `mood`、`narrativePerson`、`pace`、`ctaId` SHALL 按该题材的预设补全后整体存入 `drama_options`；`coreConflict` 允许为空，由脚本环节自行拟定一句话冲突。未选题材时该列为空。

#### Scenario: 只选题材
- **WHEN** 客户端提交 `genreId` 为 `workplace_revenge`，不填写其他短剧选项
- **THEN** 系统按该题材预设补齐情绪基调、叙事人称、节奏与结尾引导，并连同题材一起保存

#### Scenario: 填写了题材选项
- **WHEN** 客户端提交 `genreId` 为 `suspense_twist`，并显式指定 `pace` 为 `fast`
- **THEN** 系统保留用户填写的 `pace`，只补全其余未填写选项

### Requirement: 创建任务异步执行

创建接口 SHALL 立即返回 202 与任务记录，脚本生成通过队列异步执行，客户端轮询任务状态获取结果，不同步等待。

#### Scenario: 创建成功
- **WHEN** 客户端提交一组合法输入
- **THEN** 系统返回 202 与状态为 `pending` 或 `scripting` 的任务记录，并投递脚本任务

### Requirement: 任务状态机

任务状态 SHALL 按 `pending → scripting → scripted → rendering → clips_ready → composing → rendered` 推进，脚本、镜头生成、合成任一步失败时进入 `failed` 并记录失败阶段（`script` / `video` / `compose`）。

#### Scenario: 只生成脚本
- **WHEN** 脚本生成成功且用户未继续提交镜头生成
- **THEN** 任务停留在 `scripted` 状态

#### Scenario: 脚本失败
- **WHEN** 脚本步骤在重试耗尽后仍然失败
- **THEN** 任务状态为 `failed`，失败阶段为 `script`，`error` 记录错误信息

### Requirement: 同一步骤并发提交只有一个成功

每次提交一个步骤 SHALL 使用带 `attempt` 的条件更新把状态推进到该步骤的执行中状态并使 `attempt` 加 1，条件不匹配时不修改任何数据并返回 409。

#### Scenario: 两次点击同时提交渲染
- **WHEN** 同一任务的渲染接口在同一时刻被调用两次
- **THEN** 只有一次条件更新成功并获得 202，另一次返回 409，队列中只有一条渲染任务

#### Scenario: 任务正在执行
- **WHEN** 任务状态为执行中，客户端再次提交同一或另一步骤
- **THEN** 系统返回 409，不创建新任务

### Requirement: 执行中与中断的判定

`running` 表示任务状态为执行中且当前 `attempt` 对应的队列任务仍在排队或执行；`interrupted` 表示状态为执行中但队列任务已不存在或已结束（例如 worker 中途退出）。`interrupted` 的任务 SHALL 允许用户重新提交。

#### Scenario: worker 中途退出
- **WHEN** 任务状态为 `rendering`，但对应 `jobId` 的队列任务已不在等待、执行、延迟或优先级队列中
- **THEN** 详情接口返回 `interrupted=true`，用户可以重新提交渲染

### Requirement: 重新生成与定向优化的前置条件

不在执行中的任务都可以重新生成脚本；定向优化 SHALL 只允许修改 `target` 指定的文本字段（`script` 或 `camera`）与 `shotNumbers` 指定的镜头，并且要求提交的 `attempt` 与 `reviewedAt` 与当前稿件一致。

#### Scenario: 审核版本已过期
- **WHEN** 客户端提交定向优化时携带的 `attempt` 小于任务当前 `attempt`
- **THEN** 系统返回 409，不修改脚本

#### Scenario: 指定不存在的镜头
- **WHEN** 客户端提交的 `shotNumbers` 中包含当前分镜不存在的镜头号
- **THEN** 系统返回 409

### Requirement: 发布文案可独立修改

`publishCopy` 与 `hashtags` SHALL 可以在有脚本之后独立修改，不影响脚本与成片；没有脚本或正在写脚本时拒绝修改。

#### Scenario: 修改发布文案
- **WHEN** 任务已有脚本，用户提交新的 `publishCopy` 与 `hashtags`
- **THEN** 系统保存修改并返回最新任务，不触发任何队列任务

### Requirement: 任务列表分页

任务列表 SHALL 按创建时间倒序返回，使用统一的 `page`、`pageSize` 分页参数，响应包含 `items`、`total`、`page`、`pageSize`。

#### Scenario: 翻页查询
- **WHEN** 客户端请求第 2 页、每页 10 条
- **THEN** 系统返回第 11–20 条记录与总数

### Requirement: 对外响应结构统一

所有接口 SHALL 由统一拦截器包裹为 `{ code, msg, data, requestId }`，错误由全局过滤器返回 `{ code, errorCode, msg, data: null, details?, requestId, timestamp, path }`。

#### Scenario: 业务校验失败
- **WHEN** 创建请求缺少必填的画幅
- **THEN** 响应 `code` 为 400，`errorCode` 为稳定的业务错误码，`data` 为 `null`，并带上 `requestId`

### Requirement: 提交镜头生成仅要求设定图确认

提交镜头生成前 SHALL 只强制校验全部角色的设定图已确认；生成前审核 SHALL 为可选，未审核或当前内容与最近一次审核版本不一致时 SHALL NOT 阻断提交，仅在前端标注提示。

#### Scenario: 角色设定图未确认
- **WHEN** 角色设定图尚未确认，用户提交镜头生成
- **THEN** 系统返回 409，错误码为 `PRODUCT_VIEWS_NOT_CONFIRMED`

#### Scenario: 未审核直接提交镜头生成
- **WHEN** 角色设定图已确认，用户未提交生成前审核，直接提交镜头生成
- **THEN** 系统接受请求并投递渲染任务，前端标注该内容尚未经过 Bot 审核

#### Scenario: 审核后修改了台词
- **WHEN** 用户在生成前审核之后修改了某个镜头的台词，然后提交镜头生成
- **THEN** 系统接受请求，不要求重新提交审核，前端提示当前内容已偏离最近一次审核版本

### Requirement: 生成前审核素材画面核验失败时如实透出原因

生成前审核的素材画面核验失败时 SHALL 如实透出具体失败原因：视频分析模型未配置 SHALL 提示未配置模型，请求失败、超时或返回异常 SHALL 分别显示对应原因，SHALL NOT 统一替换为含糊文案。

#### Scenario: 视频分析模型未配置
- **WHEN** 生成前审核核验素材时视频分析模型未配置
- **THEN** 审核失败并提示未配置视频分析模型，引导用户先到模型设置中配置

#### Scenario: 视频分析请求失败或超时
- **WHEN** 生成前审核核验素材时视频分析请求失败、超时或返回异常
- **THEN** 审核失败并显示对应的「请求失败 / 超时 / 返回异常」具体原因
