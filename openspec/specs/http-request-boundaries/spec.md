# http-request-boundaries Specification

## Purpose
规定站主后台和公开留言服务如何接收请求体。合法客户端应得到稳定响应，未经授权或超出限制的输入应在进入业务处理前被拒绝。

## Requirements

### Requirement: Bounded JSON request parsing

后台和留言的 JSON 写入入口 SHALL 仅接收未压缩 JSON，并在读取时执行明确的字节上限。登录上限 SHALL 为 4 KiB，留言公开和内部 JSON 上限 SHALL 保持 16 KiB。其他后台 JSON 写入 SHALL 按用途设置上限。

#### Scenario: Existing browser submits a valid request
- **WHEN** 浏览器发送类型正确且大小在上限内的未压缩 JSON
- **THEN** 对应路由按原有业务和授权契约处理请求

#### Scenario: JSON request is rejected
- **WHEN** 已通过适用入口检查的请求使用不支持的内容编码、超出所用路由的限制或包含格式错误的 JSON
- **THEN** 服务分别返回 415、413 或 400，并使用该服务现有的结构化错误格式

### Requirement: Access checks precede private JSON parsing

站主写入入口 SHALL 在解析请求体前验证会话和 CSRF，登录 SHALL 先检查登录限流。私有留言写入 SHALL 在解析前验证服务凭据，公开留言的限流与 Origin 检查 SHALL 在解析前执行。

#### Scenario: Unauthenticated private request contains a body
- **WHEN** 请求携带请求体但缺少对应的有效凭据
- **THEN** 服务返回 401，请求体不交给 JSON 解析器

#### Scenario: Authenticated write lacks a valid CSRF token
- **WHEN** 已登录站主提交缺少有效 CSRF 令牌的写入请求
- **THEN** 服务返回 403，请求体不交给 JSON 解析器

#### Scenario: Request has exceeded the entrance limit
- **WHEN** 登录或公开留言请求超过对应入口限额
- **THEN** 服务在解析请求体前返回 429 和 Retry-After
