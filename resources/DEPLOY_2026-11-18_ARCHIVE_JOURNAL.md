# 2026-11-18 首页精简版与归档浏览上线

生产 `current` 和后台发布账本均指向 `20261118-archive-journal-dirty`。前端和共享渲染源码对应 `cb6db34`，发布目录名在提交前预留。回滚目标为 `20261118-web-security-dirty`。

- SRE 核对了生产中全部拟覆盖文件与 Git 父提交的字节一致性，在独立 staging 目录复制实际生产构建输入，复用线上依赖并叠加此次前端源码。线上运行 `npm run build:static` 和 `verifyRelease` 通过。
- 切换前核对了 37 篇文章正文、12 张照片、归档、作者、友情链接及车厢数据。生产凭据与留言库留在服务器原位置。
- 生产操作为短暂停止 `cirno11-api.service`，以 admin 用户运行 `python3 /var/www/cirno11/staging/20261118-archive-journal-dirty/deploy.py apply`，再启动 API。事务维护来源文件备份、不可变发布目录、后台账本和 current 链接。两个服务随即核实为 active。九条发布记录均在账本内。
- 从公网浏览器验证 390×844 和 1440×900 首页，四处英文副标均已去掉，栏目顶部横线宽度为零，最新文章标题底边分别为 667px 和 825px。博客、摄影、Lab、留言板、后台入口、会话、留言读取和 Atom 均返回 200。真实媒体缩略图返回 200 和 image/webp。
- 回滚时先核对 active release，停止站主 API，以 admin 身份运行同一 `deploy.py rollback`，随后启动 API 并复验公网。脚本验证当前链接、账本和涉及的源码，恢复上一版之前的源码和账本。此次没有执行回滚。
