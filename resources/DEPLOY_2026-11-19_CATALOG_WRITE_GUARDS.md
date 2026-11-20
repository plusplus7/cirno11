# 2026-11-19 后台目录保存保护

- 生产版本为 `20261119-catalog-write-guard-7d914de-dirty`，回滚目标为 `20261119-article-lab-fixes-7d914de-dirty`。以实际生产源码为基线，发布摄影、友链的独立加载和杂物间版本保护。同步叠加相关前端、API、内容存储及两条迁移脚本，共十二个文件，迁移脚本仅随源码发布。
- Node 22.12.0 的格式、类型和 539 项测试通过。候选在 VPS 用隔离文件存储和模拟 GitHub 响应测试版本前提与冲突。生产内容候选通过 `verifyRelease`，入口 JS 为 268,916 字节，入口为 `/static/js/index.3ebf3260.js`。公开清单 SHA-256 与切换前一致，仍有 37 篇文章、12 张照片、6 项杂物间入口。
- 从 `/var/www/cirno11/staging/20261119-catalog-write-guard-7d914de-dirty` 以 admin 执行 `python3 deploy.py check`。以 root 执行 `systemctl stop cirno11-api.service`，以 admin 执行 `python3 deploy.py apply`，以 root 执行 `systemctl start cirno11-api.service`。约两秒后回环探活通过。API、nginx、独立留言服务均为 active，当前链接与账本一致。
- 22 项公网 GET 通过。已登录的真实公网读取确认，nginx gzip 会把 HTTP ETag 转成弱 ETag，gzip 和 identity 响应中的 `Lab-Revision` 仍一致。使用公网实际加载的 Chromium 管理端验证双标签页冲突与保留新增草稿、摄影和友链独立重试。保存请求在浏览器拦截，生产内容写入为零。结果位于本地 `output/deploy/20261119-lab-catalog-guards/live-result.json`。
- 回滚前确认后台发布作业空闲，当前链接和账本与 staging 一致。停止 API，以 admin 在上述 staging 执行 `python3 deploy.py rollback`，再启动 API 并核对回环探活、公开入口和版本链接。
