# Proposal

## Why

本地审计发现，后台和公开留言使用受影响的 JSON 解析依赖，文章读取和图片处理也存在可收紧的信任边界。优先降低匿名请求造成服务中断的风险，再处理内容导入、公开渲染和后台会话撤销。

## What Changes

- 为后台和留言服务限制 JSON 解析范围、请求体大小和编码，升级受影响的运行依赖。
- 限制文章元数据为数据格式，修复文章图片的 HTML 输出边界，保留现有文章渲染能力。
- 收紧上传和外部图片解码，保留现有受支持的照片格式、原图和缩略图契约。
- 支持服务端撤销站主会话。**BREAKING**：首次切换会话格式时，已登录站主需重新登录一次。需要提交 JSON 的客户端使用未压缩 JSON。

## Capabilities

### New Capabilities

- `http-request-boundaries` — 后台和留言入口的 JSON 解析、认证顺序和错误响应契约。

### Modified Capabilities

- `admin-content-management` — 增加站主会话撤销及安全图片处理要求。
- `github-content-store` — 增加文章元数据仅按 YAML 数据解析的要求，覆盖共享本地读取链。
- `public-personal-site` — 增加公开及预览文章的图片渲染约束。

## Impact

涉及 Express 路由、留言服务、站主会话、Markdown、图片处理和 npm 锁文件。实施按风险分批，部署前需确认目标版本和原生依赖兼容性。真实线上部署与验证由后续授权决定。
