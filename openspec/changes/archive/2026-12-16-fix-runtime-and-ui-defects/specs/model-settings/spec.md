# Spec Delta

## MODIFIED Requirements

### Requirement: 模型的 API 格式与请求地址

每个模型条目 SHALL 声明 API 格式与请求地址。完整 URL 模式下系统 SHALL 直接请求该地址且不拼接任何路径；基址模式下系统 SHALL 按 API 格式拼接该格式的标准路径。图像编辑地址 SHALL 保留生成地址的路径前缀，只有无法从生成地址推出时才退回厂商根地址。API 格式 SHALL 与模型类型匹配，DashScope 图像格式 SHALL 在无参考图时使用文生图端点与请求体、有参考图时使用多模态端点。

#### Scenario: 完整 URL 模式

- **WHEN** 用户为文本模型填写 `https://api.example.com/v1/chat/completions` 并开启完整 URL
- **THEN** 脚本生成直接请求该地址，不追加 `/chat/completions`

#### Scenario: 基址模式

- **WHEN** 用户为文本模型填写 `https://api.example.com/v1` 并关闭完整 URL
- **THEN** 脚本生成请求 `https://api.example.com/v1/chat/completions`

#### Scenario: 格式与模型类型不匹配

- **WHEN** 用户为图像模型选择 OpenAI Chat Completions 格式并保存
- **THEN** 系统返回 400 校验错误，说明该格式不能用于图像模型

#### Scenario: DashScope 图像没有参考图

- **WHEN** 用户用 DashScope 图像格式生成角色设定图且没有原图与上一版设定图
- **THEN** 系统请求文生图端点并按其请求体提交，成功后轮询任务取图

#### Scenario: 基址已包含兼容模式前缀

- **WHEN** 用户把文本模型基址填写为 `https://dashscope.aliyuncs.com/compatible-mode/v1` 并测试连接或拉取模型列表
- **THEN** 系统请求 `.../compatible-mode/v1/models`，不重复拼接前缀

#### Scenario: 完整 URL 带路径前缀的编辑请求

- **WHEN** 用户为图像模型填写带路径前缀的完整生成地址（如 `https://host/openai/deployments/img/images/generations`）并使用修改意见
- **THEN** 编辑请求把最后两段路径替换为 `/images/edits`，保留原有前缀

### Requirement: 保存后即时生效

配置保存后 SHALL 对后续提交的任务立即生效，不需要重启后端；已经在执行中的任务沿用提交时的配置。保存 SHALL 同时丢弃在途的旧配置读取，保存成功后读取到的 SHALL 是新配置。

#### Scenario: 保存后立刻生成
- **WHEN** 用户保存配置后不重启后端就提交新的脚本生成
- **THEN** 新任务使用刚保存的配置

#### Scenario: 执行中的任务
- **WHEN** 用户在一个脚本任务执行期间修改了脚本引擎并保存
- **THEN** 该执行中的任务不受影响，仍使用提交时的引擎

#### Scenario: 保存时已有旧配置读取在途
- **WHEN** 一次配置读取尚未完成时用户保存了新配置
- **THEN** 保存后提交的任务使用新配置，在途读取不覆盖缓存，也不出现「尚未配置」的误报
