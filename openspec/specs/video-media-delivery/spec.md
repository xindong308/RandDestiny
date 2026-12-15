# video-media-delivery Specification

## Purpose

定义媒体读取的统一交付方式：成片、分析视频、镜头素材、角色设定图、首帧图与参考图共用同一套读取规则。本规格约束签名跳转、Range 流式写出与断连处理。

## Requirements

### Requirement: 存储可签名时直接跳转

存储服务能签发短期链接时，系统 SHALL 返回 302 跳转到该链接，并禁止浏览器与代理缓存跳转结果。

#### Scenario: 对象存储已配置
- **WHEN** 客户端请求一个可签名存储中的媒体
- **THEN** 系统返回 302 与 `Cache-Control: no-store`，由存储服务直接提供内容

### Requirement: 否则按字节范围流式写出

无法签名时，系统 SHALL 直接流式写出媒体内容，只读取请求的字节范围，不把整个文件读入内存。

#### Scenario: 请求部分内容
- **WHEN** 请求头为 `Range: bytes=100-199`
- **THEN** 系统返回 206，`Content-Range` 为 `bytes 100-199/<size>`，`Content-Length` 为 100

#### Scenario: 请求完整内容
- **WHEN** 请求不带 Range 头
- **THEN** 系统返回 200 与完整内容，`Content-Length` 等于对象大小

#### Scenario: 后缀范围
- **WHEN** 请求头为 `Range: bytes=-500`
- **THEN** 系统返回最后 500 字节

#### Scenario: 范围无法满足
- **WHEN** 请求起点大于等于对象大小，或起点大于终点
- **THEN** 系统返回 416 与 `Content-Range: bytes */<size>`

#### Scenario: 多段范围
- **WHEN** 请求头包含多段范围（如 `bytes=0-10,20-30`）或无法解析
- **THEN** 系统按完整内容返回 200

### Requirement: HEAD 请求只写响应头

`HEAD` 请求 SHALL 只返回与 `GET` 一致的状态码与响应头，不读取也不写出内容。

#### Scenario: HEAD 探测
- **WHEN** 客户端发出 HEAD 请求
- **THEN** 系统返回对应状态码与 `Content-Type`、`Content-Length`、`Accept-Ranges` 后立即结束响应

### Requirement: 媒体不存在时返回 404

流对象无法打开时 SHALL 返回 404 业务错误，而不是写出空响应。

#### Scenario: 记录存在但对象已被删除
- **WHEN** 数据库有媒体记录但存储中的对象不存在，且请求为 GET
- **THEN** 系统返回 404 与稳定的错误码

### Requirement: 客户端中断不泄漏

客户端中断连接或读取失败时，系统 SHALL 销毁读取流与响应流；响应头已发出后无法改写状态码，只记录告警日志且不输出密钥与签名。

#### Scenario: 播放中途取消
- **WHEN** 客户端在流式传输过程中断开
- **THEN** 读取流被销毁，服务端不报未捕获异常，只记录一条告警

### Requirement: 媒体响应不被缓存

媒体响应 SHALL NOT 被浏览器或代理缓存，避免签名过期后仍返回过期内容。

#### Scenario: 重复播放
- **WHEN** 客户端再次请求同一媒体
- **THEN** 响应带 `Cache-Control: no-store`
