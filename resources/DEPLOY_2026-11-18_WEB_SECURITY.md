# 2026-11-18 Web security deployment

上线发布为 `/var/www/cirno11/releases/20261118-web-security-dirty`，回滚基线为 `20261118-054703`。部署内容来自 [harden-web-security](../openspec/changes/archive/2026-11-19-harden-web-security/) 变更，按文件覆盖到真实生产基线。旧后台发布任务状态保留，原七个发布记录与新的一个发布记录均在账本内。

## 预检与切换

- 在目标 Linux x64、glibc 2.28、Node 22 环境分别验证站主 API 与独立留言包。隔离构建通过发布校验，包含 37 篇文章和 12 张照片。三个文章载荷中的 16 个修正后图片地址逐一对应原始 Markdown，照片数据不变。
- 第一次执行因无尾斜杠路由返回规范重定向而在预检阶段停止，当时没有改动服务、发布指针和账本。健康探针改用已验证的规范路径后重试。
- 实际切换命令为 `ssh root@plusplus7.com 'python3 /var/www/cirno11/staging/20261118-web-security-dirty/transaction.py apply'`，使用 SHA256 为 `effa9b4f4fc600c2245cbb95fba2c00340128a356f37ec9a2cfaf76cca37f6f7` 的脚本。事务备份受影响的源码、依赖和账本，重启两个服务，切换已校验的静态发布，并在 nginx MIME 表中加入 HEIF 与 HEIC。nginx 语法检查和 reload 均通过。

## 上线验证

- 站主 API 和留言分别在 `127.0.0.1:4000` 与 `127.0.0.1:4001` 正常运行，两者实际解析到 Express 4.22.3、body-parser 1.20.9 和 proxy-addr 2.0.8。站主 API 的 Markdown-it 14.3.3、Multer 2.5.0 与 Sharp 0.35.5 也已核实。
- 实际站主登录、Markdown 预览、退出及服务端会话撤销通过。公网首页、博客、照片、Lab 和留言读取返回 200，受保护接口返回 401，私有留言路径返回 404。
- 公网 manifest 与磁盘一致，含 37 篇文章和 12 张照片。三篇受影响文章的公网载荷与候选一致，16 个修正引用均已核对。新发布的 172 个文件和 62 个目录均由 admin 持有，以支持后台后续保留清理。
- 留言服务的真实进程命名空间拒绝访问站主环境、发布账本与 staging，可读活动 manifest 和写入私有数据目录。128 MiB 内存、32 个任务和 25% CPU 限额保留。留言启用状态和公网读取已核实。本次没有向生产留言板写入测试留言。
- 实际 WebP 返回 200 和 `image/webp`。HEIF/HEIC 映射已通过 nginx 配置检查，当时没有可用于公网 HTTP 验证的 HEIF/HEIC 原图。

## 回滚

回滚入口为 `/var/lib/cirno11-deploy/20261118-web-security-dirty/transaction.py`。有授权且护栏满足时，对该脚本传入 `rollback`。脚本核对当前发布、账本、应用和 MIME 状态再执行。旧版会话规则可能重新接受尚未到期的旧 Cookie。此次部署未执行回滚。

执行报告和校验结果在本地忽略目录 `output/deploy/20261118-web-security-dirty/`，包括 `activate-retry.log`、`postguards.json`、`dependencies.log` 和 `public-artifacts.json`。
