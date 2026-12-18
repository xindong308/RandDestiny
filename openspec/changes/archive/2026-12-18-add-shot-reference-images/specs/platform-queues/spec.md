# Spec Delta

## MODIFIED Requirements

### Requirement: 队列划分

系统 SHALL 使用 6 个队列：`video-studio`（脚本）、`video-clips`（镜头生成与合成）、`video-product-views`（角色设定图）、`video-shot-reference`（分镜参考图）、`video-analysis`（视频分析）、`video-review`（脚本与分析校验）。队列名与任务名集中定义，不使用魔法字符串。

#### Scenario: 提交合成
- **WHEN** 用户提交合成
- **THEN** 任务投递到 `video-clips` 队列，任务名为 `studio-render`，通过 `operation` 区分镜头生成与合成

#### Scenario: 提交分镜参考图生成
- **WHEN** 用户为某个分镜提交参考图 AI 生成
- **THEN** 任务投递到 `video-shot-reference` 队列，任务名为 `shot-reference-generate`

#### Scenario: 提交脚本校验
- **WHEN** 脚本生成完成需要校验
- **THEN** 任务投递到 `video-review` 队列，不与耗时的脚本、生图与渲染互相阻塞

### Requirement: 确定性任务标识

每次投递 SHALL 指定确定性的 `jobId`，格式为 `<业务记录 id>-<步骤>-<轮次>`，用 `-` 连接（BullMQ 不允许 `:`）。相同步骤重复投递 SHALL 被去重。

#### Scenario: 脚本任务
- **WHEN** 为一个任务的第 2 轮脚本投递队列任务
- **THEN** `jobId` 为 `<generationId>-script-2`

#### Scenario: 渲染与合成
- **WHEN** 投递渲染或合成任务
- **THEN** `jobId` 分别为 `<generationId>-render-<attempt>` 与 `<generationId>-compose-<attempt>`

#### Scenario: 分镜参考图
- **WHEN** 投递某个分镜的参考图生成任务
- **THEN** `jobId` 为 `<generationId>-shotref-<shotIndex>-<round>`

#### Scenario: 设定图与校验
- **WHEN** 投递设定图生成或 bot 校验
- **THEN** `jobId` 分别为 `<generationId>-views-<round>` 与 `<generationId>-script-review-<reviewAttempt>` / `<analysisId>-review-<reviewAttempt>`

### Requirement: 重试策略按成本区分

脚本、镜头生成、设定图、分镜参考图与分析任务 SHALL 使用 `attempts = 1`，失败后由用户决定是否重新提交；bot 校验 SHALL 使用 `attempts = 2` 并允许重试。

#### Scenario: 镜头生成失败
- **WHEN** 镜头生成任务失败
- **THEN** 不自动重试，记录失败原因并保留外部引用供下次恢复

#### Scenario: 校验第一次超时
- **WHEN** bot 校验第一次执行失败
- **THEN** 系统保留校验中状态并重试一次；第二次仍失败才标记校验失败