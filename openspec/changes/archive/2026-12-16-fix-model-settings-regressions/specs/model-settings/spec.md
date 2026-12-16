# Spec Delta

## MODIFIED Requirements

### Requirement: 统一模型目录：条目自带端点与密钥

系统 SHALL 提供统一模型目录，条目类型为文本、图像或视频，并自带 API 格式、请求地址、完整 URL 开关与各自的 API key。模型标识在目录内唯一并用于任务记录，已保存条目 SHALL 可编辑格式、地址、能力与密钥，但模型标识 SHALL NOT 修改。文本模型记录远端模型名，图像模型声明参考图与编辑能力，视频模型声明画质、最大时长、参考图数量、首帧与原生声音能力。

#### Scenario: 新增文本模型

- **WHEN** 用户新增 API 格式为 OpenAI Chat Completions、请求地址为完整 URL、远端模型名为 `gpt-4o-mini` 的文本模型
- **THEN** 该条目出现在脚本生成与视频分析的模型选项中

#### Scenario: 新增视频模型

- **WHEN** 用户新增 API 格式为 DashScope 异步视频、并声明 720P/1080P、最大 15 秒、最多 5 张参考图的视频模型
- **THEN** 该条目出现在镜头生成的模型选项中，并按声明能力校验请求

#### Scenario: 模型标识重复

- **WHEN** 用户新增的模型标识与目录中已有条目重复
- **THEN** 系统返回 409，不写入重复条目

#### Scenario: 条目缺少密钥

- **WHEN** 用户保存一个没有填写 API key 的模型条目
- **THEN** 系统返回 400，提示先为该模型填写密钥

#### Scenario: 删除模型后保留历史记录

- **WHEN** 用户删除一个已被历史任务使用过的模型条目
- **THEN** 系统允许删除，历史任务与素材保留原模型标识，新任务不再提供该选项

#### Scenario: 编辑已保存的模型

- **WHEN** 用户编辑一个已保存的模型条目，修改请求地址并留空密钥后保存
- **THEN** 保存成功，模型标识与已保存密钥保持不变，后续任务使用新地址

### Requirement: 模型的 API 格式与请求地址

每个模型条目 SHALL 声明 API 格式与请求地址。完整 URL 模式下系统 SHALL 直接请求该地址且不拼接任何路径；基址模式下系统 SHALL 按 API 格式拼接该格式的标准路径。API 格式 SHALL 与模型类型匹配，DashScope 图像格式 SHALL 在无参考图时使用文生图端点与请求体、有参考图时使用多模态端点。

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

### Requirement: 已有配置迁移为逐模型条目

升级时系统 SHALL 把已保存的厂商连接与模型转换为逐模型条目：模型继承所属连接的请求地址与 API key，并按模型类型与预设推断 API 格式与端点；百炼连接的文本模型 SHALL 迁移为兼容模式端点。转换后读取接口 SHALL NOT 再返回厂商连接，旧结构残留的连接与密钥 SHALL 清理。

#### Scenario: 迁移后模型可直接使用

- **WHEN** 数据库中存在一条百炼连接与其名下的视频模型，升级到新结构后读取模型设置
- **THEN** 该模型条目带有百炼的请求地址与该连接的密钥，可直接用于镜头生成，无需重新配置

#### Scenario: 百炼的文本模型

- **WHEN** 旧配置里百炼连接下的文本模型迁移到新结构
- **THEN** 该条目的请求地址指向百炼兼容模式端点，脚本生成与视频分析可直接使用

#### Scenario: 读取接口只返回模型

- **WHEN** 客户端读取迁移后的模型设置
- **THEN** 响应只包含模型条目、默认模型与版本信息，不再包含厂商连接字段

#### Scenario: 引用缺失连接的模型

- **WHEN** 旧配置中的模型引用的连接不存在或该连接没有可用的请求地址
- **THEN** 迁移丢弃该模型条目，并清空指向它的默认模型

#### Scenario: 旧结构没有模型但有连接

- **WHEN** 旧配置只有厂商连接、没有任何模型
- **THEN** 迁移清空这些连接及其密钥，读取接口只返回空模型列表
