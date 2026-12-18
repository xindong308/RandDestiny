# Spec Delta

## ADDED Requirements

### Requirement: 旧多模态条目加载时迁移

模型设置加载时 SHALL 把旧版保存的「多模态」模型条目（`apiFormat` 为 OpenAI Chat Completions 且缺少图像能力字段）在内存中迁移为图像生成格式，SHALL NOT 因旧条目导致整份模型设置回退为空配置。

#### Scenario: 旧多模态条目沿用 OpenAI Chat Completions
- **WHEN** 数据库中保存了一个 `apiFormat` 为 `openai-chat-completions`、缺少参考图 / 编辑能力字段的多模态模型
- **THEN** 系统加载时把该条目迁移为 `dashscope-image` 并补齐默认能力字段，其余模型与默认值保持不变

### Requirement: 运行摘要包含分镜参考图环节

视频工作室的运行模型摘要 SHALL 包含分镜参考图生成环节的默认模型与配置状态，与脚本、分析、角色设定图、镜头生成环节一致。

#### Scenario: 读取运行模型摘要
- **WHEN** 客户端请求 `video-studio/meta`
- **THEN** `models` 摘要中包含分镜参考图环节的默认模型（未配置时为 `null`）与 `configured` 标记

## MODIFIED Requirements

### Requirement: 多模态模型使用图像生成格式

「多模态」类型的模型 SHALL 采用图像生成 API 格式（`dashscope-image`，支持参考图、首帧与编辑）以产出图片，SHALL NOT 使用 OpenAI Chat Completions（文本输出）。

#### Scenario: 多模态模型可选 API 格式
- **WHEN** 用户把模型类型切换为「多模态」
- **THEN** API 格式仅提供图像生成格式（`dashscope-image`），不提供 OpenAI Chat Completions

#### Scenario: 多模态模型出图能力
- **WHEN** 一个多模态模型被保存
- **THEN** 该模型按图像生成格式出图，可接受参考图/首帧并输出图片，保存后类型仍为多模态

#### Scenario: 多模态模型可配置图像能力
- **WHEN** 用户在自定义模型弹窗中选择「多模态」类型并展开高级配置
- **THEN** 表单显示参考图支持与基于上一版编辑能力字段，与图像模型一致

### Requirement: 分镜参考图生成环节使用图像模型

「分镜参考图生成」环节 SHALL 使用图像模型（`IMAGE`），其默认模型 SHALL 只接受图像模型；该环节 SHALL NOT 要求使用「多模态」模型。

#### Scenario: 为分镜参考图生成选择默认模型
- **WHEN** 用户为「分镜参考图生成」环节选择默认模型
- **THEN** 系统只接受图像模型（如 `dashscope-image`，支持参考图/首帧）

#### Scenario: 未配置分镜参考图模型的提示
- **WHEN** 用户未配置分镜参考图环节的默认模型并提交生成
- **THEN** 系统返回可读错误，提示配置「图像模型」，不出现「多模态模型」字样