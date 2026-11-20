# 2026-11-20 前端模块拆分验收版上线

- 当前生产版本为 `20261120-refactor-followup-7d914de-dirty`。从线上源码和公开快照叠加五个文件，部署归档标签按需统计、静态文章后续正文图的优先级提示，以及后台文章列表独立加载。同步更新发布产物校验，兼容旧版本原样正文和新版优先级提示。
- 本地格式、类型和 543 项测试通过。隔离候选通过发布校验，167 个已有文件逐字节一致。37 篇文章的负载和公开清单保持原内容。15 份静态文章文档加了 104 个优先级提示。首屏 JS 为 268,927 字节，低于 270,000 字节上限。
- 用生产候选产物在 Chromium 验证了归档标签筛选，以及后台关于接口和发布状态暂缓时文章列表仍能显示。关于接口返回 503 时，列表保留且错误提示可见。
- 公网复验覆盖 37 篇预渲染文章、普通页面与杂物间及文章 404、Markdown 杂物间详情、后台两个入口、API、媒体、订阅和静态资源。已登录的后台只读检查返回 37 篇文章、12 张照片和 6 个杂物间条目。记录见 `output/deploy/20261120-refactor-followup-7d914de-dirty/` 和 `output/deploy/refactor-20261120-independent/`。
- 从 `/var/www/cirno11/staging/20261120-refactor-followup-7d914de-dirty` 以 admin 运行 `python3 deploy.py check`。以 root 停止 `cirno11-api.service`，以 admin 运行 `python3 deploy.py apply`，再以 root 启动 API 并核验回环及公网健康。nginx 和留言服务继续运行。发布账本保留六条记录，所有此前发布目录均保留。

## 回滚

回滚目标为 `20261120-063126`，已通过新校验器。确认发布任务空闲且账本仍与 staging 的上线后快照相符。以 root 停止 API，以 admin 在上述 staging 执行 `python3 deploy.py rollback`，再启动 API 并核验回环会话、文章与杂物间路由。
