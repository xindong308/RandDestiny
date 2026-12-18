# Spec Delta

## ADDED Requirements

### Requirement: 分镜参考图生成环节使用图像模型

「分镜参考图生成」环节 SHALL 使用图像模型（`IMAGE`），其默认模型 SHALL 只接受图像模型；该环节 SHALL NOT 要求使用「多模态」模型。

#### Scenario: 为分镜参考图生成选择默认模型
- **WHEN** 用户为「分镜参考图生成」环节选择默认模型
- **THEN** 系统只接受图像模型（如 `dashscope-image`，支持参考图/首帧）

### Requirement: 多模态模型使用图像生成格式

「多模态」类型的模型 SHALL 采用图像生成 API 格式（`dashscope-image`，支持参考图、首帧与编辑）以产出图片，SHALL NOT 使用 OpenAI Chat Completions（文本输出）。

#### Scenario: 多模态模型可选 API 格式
- **WHEN** 用户把模型类型切换为「多模态」
- **THEN** API 格式仅提供图像生成格式（`dashscope-image`），不提供 OpenAI Chat Completions

#### Scenario: 多模态模型出图能力
- **WHEN** 一个多模态模型被保存
- **THEN** 该模型按图像生成格式出图，可接受参考图/首帧并输出图片，保存后类型仍为多模态

### Requirement: 保存多模态模型不丢失类型

模型设置 SHALL 在保存时保留「多模态」类型，SHALL NOT 把多模态模型改写为文本模型。

#### Scenario: 保存多模态模型
- **WHEN** 用户新建并保存一个「多模态」模型
- **THEN** 服务器按「多模态」类型保存，重新加载后类型仍为多模态，而非文本模型

## MODIFIED Requirements

### Requirement: 模型类型支持多模态

模型设置 SHALL 支持「多模态」作为与文本、图像、视频并列的第 4 类模型类型；多模态 SHALL 在类型下拉与模型目录中展示，并使用图像生成格式出图。由于各环节默认模型按模型类型精确匹配，多模态类型 SHALL NOT 出现在要求图像模型的环节（角色设定图、分镜参考图）默认模型候选中。

#### Scenario: 创建多模态模型
- **WHEN** 用户在模型设置中新建模型并选择「多模态」类型
- **THEN** 系统按该类型保存，模型目录中出现该模型，可按图像生成格式出图

#### Scenario: 类型展示
- **WHEN** 模型设置的类型筛选或下拉展开
- **THEN** 可选类型包含文本、图像、视频与多模态四种

## REMOVED Requirements

### Requirement: 分镜参考图生成环节

**Reason**: 该环节的期望模型类型从「多模态」改为「图像模型」，且本期改为真正生成分镜参考图，不再保留「本期不生成」的占位语义。

**Migration**: 见新增需求「分镜参考图生成环节使用图像模型」；用户在模型设置中为「分镜参考图生成」选择图像模型。

### Requirement: 前端表单允许多模态模型使用 OpenAI Chat Completions 格式

**Reason**: 多模态模型改为使用图像生成格式（`dashscope-image`）出图，不再允许 OpenAI Chat Completions（文本输出）。

**Migration**: 见新增需求「多模态模型使用图像生成格式」；已保存的多模态模型按图像生成格式校验与出图。