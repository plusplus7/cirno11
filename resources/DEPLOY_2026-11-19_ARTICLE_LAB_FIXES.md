# 2026-11-19 文章与杂物间回归修复

- 当前生产版本为 `20261119-article-lab-fixes-7d914de-dirty`，上一版本为 `20261119-lab-admin-25503d2`。以生产发布源码为基线，叠加本地 `7d914de` 工作区中 `App.tsx`、`BlogDetail.tsx`、`AdminApp.tsx` 和 `LabManager.tsx` 的修复。
- Node 22.12.0 下 `qa:base` 通过。用实际公开数据构建并通过 `verifyRelease`，入口 JS 合计 268,916 字节。切换前后公开清单 SHA-256 均为 `89158f35fe479260cd370823725e1015be069d61c7b7467bc1ec1fac82e4c154`，包含 37 篇文章、12 张照片和 6 项杂物间入口。与上一版本对照，已有文件只更新了 46 个 HTML 页面的入口资源引用，并增加新哈希的 JS 与 CSS。
- 预检确认后台无发布作业。进入 `/var/www/cirno11/staging/20261119-article-lab-fixes-7d914de-dirty`，以 admin 执行 `python3 deploy.py check`。以 root 执行 `systemctl stop cirno11-api.service`，以 admin 执行 `python3 deploy.py apply`，再以 root 执行 `systemctl start cirno11-api.service`。约 2.5 秒后回环会话探活通过。API、nginx 和留言服务均为 active，`current` 与发布账本一致。生产操作仅涉及候选、发布源码、版本链接和账本。
- 公网复查验证 37 篇文章的预渲染正文与独立 JSON 一致，Atom 含 37 项。1440px 和 390px Chromium 验证文章、六张杂物间封面、摄影 EXIF 和留言板，Caeloris 另验四条路线、地图和星图。通过浏览器拦截验证文章请求乱序、两层脚本下载失败、杂物间加载重试和重复标识保护。
- 同一轮复扫发现两条仍可触发整表覆盖的保存路径。多个后台标签页共用旧目录时，后一次杂物间保存会覆盖前一次。文章请求失败时，摄影和友链编辑器可从空数组发起整表保存。两项均用公网后台脚本和模拟接口复现，生产数据写入为零。复扫结果位于本地 `output/deploy/20261119-frontend-regressions/live-result.json`。
- 回滚前确认没有发布作业，且 `current` 和账本与本次 staging 匹配。停止 API，以 admin 在同一 staging 执行 `python3 deploy.py rollback`，启动 API 后核对回环会话、公网页面和上一版本指针。
