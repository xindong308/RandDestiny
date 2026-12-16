# Proposal

## Why

云端模型改造完成后，静态检查与现有测试均通过，但代码审查发现若干只在真实调用或配置变更时触发的缺陷：阿里云百炼文本模型请求会打到错误端点；不可重试的视频提交错误被误记为「待核对」；角色设定图未配置图像模型时不留失败记录；排队中的镜头会在配置变化后提交不受支持的参数。这些问题会让用户看到成功保存的配置却无法生成，或让失败任务无法按预期重试与排查。

## What Changes

- 修正文本模型端点解析：按厂商预设区分 OpenAI 兼容端点与阿里云百炼兼容模式端点，避免把 `/chat/completions` 拼到百炼根地址。
- 修正视频提交错误分类：云端创建任务返回不可重试的 4xx 参数错误时，镜头直接标记失败并保留可读原因，不再进入「待核对」。
- 修正角色设定图失败留痕：脚本首次成功但未配置图像模型时，为每个角色写入失败记录与原因，而不是只写日志。
- 补全图像模型能力校验：上一版设定图作为参考图时同样要求模型声明参考图能力。
- 在 worker 执行前重新校验镜头参数：排队期间默认模型或模型能力变化时，按当前模型重新校验画质、时长、参考图与音频能力，不支持则失败并给出原因。
- 模型设置表单增加保存前校验：模型标识格式、模型类型与厂商预设能力不匹配时在前端直接提示，不再等到后端 400。
- 限制云端图片结果下载地址为 http/https，并拒绝私有网段与 localhost，避免模型返回任意地址造成服务端请求伪造（SSRF）。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

无。本次是缺陷修复，全部改回既有规格已要求的行为：模型设置、云端接入、镜头生成与角色设定图的主规格不变；不新增、不修改、不删除 Requirement。因此本变更在 `.openspec.yaml` 中声明 `skip_specs: true`。

## Impact

- 影响代码：`apps/server/src/integrations/agent`、`apps/server/src/integrations/image-gen`、`apps/server/src/modules/video/clips`、`apps/server/src/modules/video/views`、`apps/web/src/features/model-settings`。
- 契约：不改 `packages/shared` 的 schema、枚举或接口返回结构，前端无需适配新字段。
- 数据库：不改表结构，不需要迁移。
- 外部调用：百炼文本模型改走 `compatible-mode/v1/chat/completions`；其余厂商仍使用连接中配置的兼容端点。
- 测试：补充端点解析、不可重试提交失败、未配置图像模型留痕、参考图能力校验、worker 重校验与表单校验的用例。
