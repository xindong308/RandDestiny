# Spec Delta

## ADDED Requirements

### Requirement: 前端表单允许多模态模型使用 OpenAI Chat Completions 格式

模型设置表单 SHALL 允许「多模态」类型的模型使用 `OpenAI Chat Completions`（`openai-chat-completions`）API 格式；保存前校验 SHALL NOT 因此报「不能用于多模态模型」。多模态模型的 API 格式下拉 SHALL 至少提供该格式选项。

#### Scenario: 创建多模态模型并选择 OpenAI Chat Completions
- **WHEN** 用户在模型设置中选择「多模态」类型，并把 API 格式选为 `OpenAI Chat Completions`
- **THEN** 表单校验通过，不提示「OpenAI Chat Completions 格式不能用于多模态模型」

#### Scenario: 多模态模型可选 API 格式
- **WHEN** 用户把模型类型切换为「多模态」
- **THEN** API 格式下拉提供 `OpenAI Chat Completions` 格式可选