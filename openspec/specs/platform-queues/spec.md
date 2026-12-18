# platform-queues Specification

## Purpose

定义异步任务的队列划分与执行约定。写脚本、生成镜头、合成、生成设定图、分析视频与 bot 校验都是长耗时或高成本操作，必须异步执行并通过确定性任务标识保证幂等，使重试与进程重启不会产生重复数据或重复扣费。

## Requirements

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

### Requirement: 处理器只在 worker 进程注册

队列处理器 SHALL 只注册在 `video-worker.module.ts`，由 worker 进程消费；API 进程是否同时消费由 `API_RUN_WORKERS` 控制。

#### Scenario: 生产环境
- **WHEN** 以 worker 进程独立运行时
- **THEN** API 进程不注册处理器，只负责接收请求与投递任务

### Requirement: 先提交状态再投递

每次提交步骤 SHALL 先完成状态变更的条件更新，成功后再投递队列任务；投递失败时直接把业务记录标记为失败。

#### Scenario: 投递失败
- **WHEN** 状态已推进为执行中但队列投递抛错
- **THEN** 系统把业务记录标记为失败并记录错误，不留下永远执行中的僵尸状态

#### Scenario: 事务内改状态
- **WHEN** 状态变更在事务中执行
- **THEN** 必须等事务提交后再投递队列任务，因为 worker 的回报是带前置状态的条件更新，提交前看不到新状态会丢弃回报

### Requirement: 回报使用条件更新

worker 写回结果 SHALL 携带 `attempt` 与前置状态做条件更新；已被新提交取代的旧任务 SHALL 直接跳过，不覆盖新结果。

#### Scenario: 旧任务晚到
- **WHEN** 旧一轮任务在新提交之后才执行完成并回报
- **THEN** 条件更新匹配不到记录，旧结果被丢弃，新结果不受影响

### Requirement: 重试耗尽后标记业务失败

队列重试耗尽后，系统 SHALL 把对应业务记录标记为失败并记录失败阶段，而不是让记录停留在执行中。

#### Scenario: 最终失败
- **WHEN** 任务的最后一次重试也失败
- **THEN** 业务记录状态为 `failed`，写入错误信息与失败阶段

### Requirement: 队列日志带业务标识

队列任务日志 SHALL 带业务记录 id（如 `generationId`、`analysisId`）与 `requestId`，且不输出密钥、令牌与用户隐私数据。

#### Scenario: 记录脚本失败日志
- **WHEN** 脚本步骤失败
- **THEN** 日志包含 `generationId`、`attempt` 与错误信息，不包含密钥
