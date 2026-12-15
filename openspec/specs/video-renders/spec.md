# video-renders Specification

## Purpose

定义成片库与成片评分。成片库收录平台合成的成片与用户自行上传的成片，供回顾、播放与评分，评分结果用于判断哪类成片更值得复用。本规格约束上传校验、去重、播放与评分口径。

## Requirements

### Requirement: 成片上传校验

上传成片 SHALL 只接受 MP4、MOV、WebM，单文件不超过 100 MB；真实类型按文件头识别，不信任客户端提供的文件名与 MIME。

#### Scenario: 上传伪装扩展名的文件
- **WHEN** 用户把一段 WebM 重命名为 `.mp4` 上传
- **THEN** 系统按文件头识别为 WebM 并正确记录内容类型

#### Scenario: 上传超过 100 MB
- **WHEN** 上传的文件超过 100 MB
- **THEN** 系统拒绝并返回校验错误

#### Scenario: 上传不支持的格式
- **WHEN** 上传的文件头不属于 MP4、MOV 或 WebM
- **THEN** 系统拒绝并返回校验错误

### Requirement: 成片按内容去重

系统 SHALL 以文件内容的 `sha256` 全局去重；上传已存在的内容时返回已有成片记录并标记 `created=false`，不重复存储。

#### Scenario: 重复上传同一文件
- **WHEN** 用户再次上传一个此前已上传过的成片
- **THEN** 系统返回已有成片且 `created=false`，存储中不新增对象

### Requirement: 成片播放

成片播放 SHALL 支持单段 HTTP Range 请求，并按媒体读取规则返回 200 完整内容或 206 部分内容，无法满足时返回 416。

#### Scenario: 拖动进度条
- **WHEN** 播放器请求从第 10 MB 开始的部分内容
- **THEN** 系统返回 206 与对应的 `Content-Range`、`Content-Length`

### Requirement: 成片列表

成片列表 SHALL 按创建时间倒序分页返回，并附带每部成片的评分次数与最近评分时间。

#### Scenario: 查看成片库
- **WHEN** 客户端请求成片列表第一页
- **THEN** 系统返回成片条目、评分次数、最近评分时间与总数

### Requirement: 五维评分

评分 SHALL 覆盖开场钩子、脚本、画面、声音、节奏五个维度，每维 1–5 分整数，可附不超过 20 个标签与 2000 字评语；同一评分人对同一成片再次提交时覆盖已有评分。

#### Scenario: 首次评分
- **WHEN** 本地用户为某部成片提交五个维度的分数
- **THEN** 系统创建该评分记录并标记 `created=true`

#### Scenario: 修改评分
- **WHEN** 同一评分人再次为该成片提交评分
- **THEN** 系统覆盖原记录并标记 `created=false`，不产生重复评分

#### Scenario: 分数越界
- **WHEN** 某个维度提交 0、6 或 3.5
- **THEN** 系统返回 400 校验错误

### Requirement: 评分汇总

系统 SHALL 提供评分汇总：各维度均分、分数分布、最强与最弱维度、高频标签与近期评语，可按成片与时间范围过滤。

#### Scenario: 查看整体表现
- **WHEN** 客户端请求汇总且不带筛选
- **THEN** 系统返回各维度均分、分布、最强与最弱维度、高频标签与近期评语

#### Scenario: 时间范围非法
- **WHEN** 请求的 `since` 晚于 `until`
- **THEN** 系统返回 400 校验错误
