# 2026-11-20 文章图片弹层焦点

- 生产版本为 `20261120-reading-focus-7d914de-dirty`。从生产源码叠加 `src/client/ArticleReadingExperience.tsx` 的一处焦点修复，文章弹层打开后直接聚焦关闭按钮。
- 格式、类型和 539 项测试通过。实际公开内容通过 `verifyRelease`，首屏 JS 为 268,916 字节，公开清单保持 37 篇文章、12 张照片和 6 项杂物间入口，SHA-256 与发布前一致。22 项公网 HTTP 检查通过。1440px 和 390px 的 Chromium 载入生产阅读脚本 `/static/js/async/281.efcb9098.js`，确认打开后聚焦关闭按钮、Tab 与 Shift+Tab 留在弹层、Escape 关闭并把焦点交还原图入口。
- staging 为 `/var/www/cirno11/staging/20261120-reading-focus-7d914de-dirty`。以 admin 执行 `python3 deploy.py check`，以 root 停止 `cirno11-api.service`，以 admin 执行 `python3 deploy.py apply`，再启动 API 并探活。API、nginx 和留言服务均为 active，当前链接与发布账本一致。
- 回滚目标为 `20261119-catalog-write-guard-7d914de-dirty`。确认后台发布空闲且账本与 staging 一致后，停止 API，以 admin 在同一 staging 执行 `python3 deploy.py rollback`，启动 API 后检查回环会话和公网文章。

## 文章入口 404

- 在主站 TLS 配置加入 `/blog/` 专用静态路由。找不到文章时使用既有 `404.html`，保留 HTTP 404。生产 nginx 1.14.1 的隔离验证及安装后的 `nginx -t` 通过，以 root 执行 `systemctl reload nginx.service`。API 和留言进程保持运行。
- 全部 37 篇文章返回预渲染正文和 200，规范重定向保留查询参数。五种缺失路径的 GET 和 HEAD 返回 404，并保留 CSP、HSTS 与 no-cache。20 项其他路由检查通过，公开清单哈希与重载前一致。可用 `python3 -m unittest discover -s scripts/ops -p 'test_nginx_article_routes.py'` 在本地用 nginx 容器回归。
- 回滚前核对 `/etc/nginx/nginx.conf` 的 SHA-256 为 `391e54bc75bb4fc99404da6ecc92a3f1366259758d8779f74ee162f172cf8af3`。原配置位于 `/root/cirno11-nginx-20261120-soft404/before.conf`，SHA-256 为 `9800edceb2e18590af1acd36dc396941f181d8594776f1969dce5f3f589efd7e`。原子恢复配置后执行 `nginx -t` 和 `systemctl reload nginx.service`，再复核路由与服务健康。
