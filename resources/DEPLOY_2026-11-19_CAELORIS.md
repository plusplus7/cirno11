# 2026-11-19 Caeloris 管理与轨迹发布

生产版本 `20261119-caeloris-af94b50` 部署自 `af94b50`。上一个版本为 `20261118-caeloris-b2c7e87`。

- 在生产 staging 中复制线上构建输入、复用线上依赖，叠加 9 个通过 SHA-256 校验的代码文件，运行 `npm run build:static`。当日生成的首页日期基准有变化，因此从当前线上 release 复制静态内容，再加入本次变更的 JS/CSS、新入口引用及查看器文件。新旧入口资源均可访问。
- `verifyRelease` 验证通过。切换前检查公开清单、37 篇文章正文、12 张照片及车厢数据，在后台发布作业空闲时以 `systemctl stop cirno11-api`、`python3 deploy.py apply`、`systemctl start cirno11-api` 切换。发布源、账本和 `current` 已同步。
- 公网首页、文章、摄影、杂物间、Caeloris、后台入口及后台入口脚本均返回 200。API 重启后恢复 active，会话接口正常。已登录管理员查询返回现有 4 条路线，逐条核对了公开列表中的 ID、名称与标签。对虚构 ID 分别测试匿名、缺 CSRF 和合法管理员改名请求，返回 401、403 和 404。验证后已注销会话，SQLite 文件校验值与部署前相同。
- 公网浏览器验证标签筛选、移除分类后的界面、轨迹线与 6 张底图瓦片。使用测试会话数据加载生产管理端 bundle，在桌面和手机尺寸验证了布局、改名以及默认 WGS84。
- 回滚脚本位于 `/var/www/cirno11/staging/20261119-caeloris-af94b50/deploy.py`。确认没有后台发布进行且账本与该目录中的 `ledger.after` 一致后，停止 API，以 admin 在该目录执行 `python3 deploy.py rollback`，再启动 API。脚本还原本次发布涉及的应用源码、版本链接和账本。随后核验公开入口、后台和轨迹数。
