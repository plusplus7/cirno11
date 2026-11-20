# 2026-11-20 全站 HTTP 404

经站主确认，上线全站 404 和已发布 Markdown 杂物间详情的静态入口。生产静态版本仍为 `20261120-063126`。当前链接和五条发布账本记录保持原样，API 和留言服务进程持续运行。

静态候选的 213 个原有文件逐字节一致，仅新增路由文档标记和一个已启用的 Markdown 杂物间详情。SRE 将补充文档放在发布目录之外，nginx 仅在当前链接指向此版本时通过内部路径读取它。后续构建由更新后的生成器提供完整路由文档和标记。旧版本回滚仍可通过兼容路由打开已有的杂物间详情。

在目标 nginx 1.14.1 中隔离验证当前、后续和旧版发布目录。SRE 安装候选生成器和主站 TLS 配置，运行 `nginx -t` 后执行 `systemctl reload nginx.service`。

- SRE 公网验证覆盖 37 篇文章、12 项未知路径 GET/HEAD、3 种已发布 Markdown 详情地址、两个后台入口以及 26 项 API、媒体、静态资源和订阅检查。404 页面保留 CSP、HSTS 和 no-cache。
- 独立公网复验另通过 29 项 HTTP 检查，以及 1440px 和 Pixel 7 模拟 Chromium 的错误页、杂物间导航和刷新、文章与后台登录页检查。记录位于 `output/deploy/20261120-public-routes-7d914de-dirty/public-verification.json` 和 `output/deploy/whole-site-404-independent/`。

## 回滚

备份目录为 `/root/cirno11-nginx-20261120-public-404/`，包含 `before.conf` 和 `before-generator.ts`。先核对当前 `/etc/nginx/nginx.conf` 的 SHA-256 为 `56427ac38d5410d0c3119ac93bd7b2835f7e642394fd471d8dc5e09bb2e00afc`，生成器的 SHA-256 为 `d816a1a65ece9ed52eb01ac90111b26f950f5a36a959e8ae66cd486ed39d5958`。确认一致后，先原子恢复 nginx 配置，执行 `nginx -t` 及 `systemctl reload nginx.service`，再原子恢复生成器。复查已发布杂物间详情、后台入口和文章 404。该回滚沿用当前静态版本和发布账本。
