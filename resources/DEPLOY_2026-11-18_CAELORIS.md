# 2026-11-18 Caeloris 上线

生产版本为 `20261118-caeloris-731fcca`，源码提交为 `731fcca`。从 [杂物间](https://plusplus7.com/lab) 进入 [Caeloris](https://plusplus7.com/lab/caeloris/)。

- SRE 在生产独立目录复用站上构建输入和依赖，叠加 38 个运行时文件。候选和原版本通过 `verifyRelease`。切换前已核对完整内容清单（忽略生成时间）、37 篇文章正文、12 张照片及两份车厢数据。一处可选文章封面远程刷新使用了已有缓存。
- `current` 和后台发布账本指向同一版本。账本保留 10 个版本。站主 API 和留言服务均为 active。站主私有目录为 `/var/www/cirno11/caeloris-private`，属主 admin，权限 0700，由首次发布轨迹时创建 SQLite 文件。
- 公网公开列表返回 200 和空数组，缺失详情返回 404。站主读取上传列表返回 200，匿名上传返回 401，站主会话缺变更凭据时上传返回 403。上线验证保留生产轨迹库为空。
- 公网 Chromium 验证了杂物间的旅行车厢位于首位、阅读电台位于末位，以及背向观众的 Caeloris 封面和发布源图逐字节一致。手机视口在真实站点打开合成 GPX，验证了海拔选点、星图时间联动和刷新清除。导入及浏览期间网络检查仅观察到站内查看器静态资源。
- 回滚目标为 `20261118-archive-journal-dirty`。先核对当前版本，停止 `cirno11-api.service`，以 admin 运行 `python3 /var/www/cirno11/staging/20261118-caeloris-731fcca/deploy.py rollback`，随后启动 API。脚本核对当前链接、账本和源码，再恢复上一版和账本。最后核验服务和公网入口。
