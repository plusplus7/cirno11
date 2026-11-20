# 留言板开发与验收

产品约定见 [留言板主规范](../openspec/specs/guestbook/spec.md)，任务与验收见 [2026-11-20 归档](../openspec/changes/archive/2026-11-20-add-unified-guestbook/tasks.md)。全站 `/guestbook` 与文章底部共用 SQLite 讨论；回复单层平铺，继承主帖来源。昵称不是账号。正文、昵称、引用和管理页面均按文本显示，网址不可点击；不要接入文章 Markdown 渲染器。

## 本地运行

使用 `.nvmrc` 的 Node22.12（支持 Node22/24），安装依赖时允许 better-sqlite3 自身的原生构建；切换 Node ABI 后应在对应 Node 下重新安装/重建该依赖。不要用本机 Node27 的 ABI153 加载为 Node22 ABI127 编译的文件。生产旧系统 Node 不做全局升级；目标 ABI/glibc 必须另行检查。

- `npm run start:guestbook`：独立进程，只监听127.0.0.1:4001。
- `npm run dev`：原 owner 后台4000。
- `npm run dev:frontend`：前端3000，`/api/guestbook/` 优先代理4001，其他 `/api` 保留4000。
- `npm run guestbook:backup -- <data-root> <backup-dir>`：一致性备份，保留最近3份已完成快照。半成品使用 `.pending`，完成单文件化、完整性/外键校验与 fsync 后才原子发布并轮换。备份与恢复通过同目录 POSIX 内核锁互斥，需系统 Python3（隔离模式 stdlib fcntl，无额外 Python 包）；异常退出自动释放锁，下次备份清理本工具的中断残留。
- `npm run guestbook:restore -- <backup-file> <new-empty-data-root>`：仅隔离恢复；验证完整性及外键，不允许覆盖已有文件。

留言进程不自动读取仓库 `.env`。仅为它提供独立私有 env（模板 `scripts/ops/guestbook.env.example`）；不能直接复制 owner 的 `.env`。必需 GUESTBOOK_SERVICE_KEY 与 GUESTBOOK_IP_KEY 是两个不同的32字节以上随机秘密，使用正常 secret 管理流程注入。原 owner API 只需共享 GUESTBOOK_SERVICE_KEY 和 GUESTBOOK_PORT，不读取数据库。

现有公开 sitekey `0x4AAAAAAF69HXGeC5sjtUal` 可提交到代码。真实 secret 只放被忽略的私有环境文件；本次从误放在 `.env.example` 的 CLOUDFLARE_TURNSTILE_SECRET 移入 `.env.guestbook.local` 的 TURNSTILE_SECRET_KEY，未输出值。运行端只接受 TURNSTILE_SECRET_KEY，不读取示例别名。真实 hostname 必须精确等于部署 origin 的hostname；生产不允许localhost。缺验证码配置时读取可用、匿名写入关闭。不能用测试 key/模拟验证作为生产验收证据。

## HTTP 边界

公开接口 `/api/guestbook/`：

- GET `config` → `{sitekey,enabled}`。
- GET `threads?article=<slug>&limit=20&cursor=...` → `{items,nextCursor?}`，主帖倒序。article省略为全站，limit1–50；cursor绑定范围。
- GET `threads/:id` → 同形单讨论页，供稳定定位链接。
- GET `threads/:id/replies?limit=20&cursor=...` → 回复正序；`around=<message-id>` 可定位深处回复，与cursor互斥。
- POST `threads` → `{nickname,body,idempotencyKey,token,articleKey?}`。
- POST `threads/:id/replies` → `{nickname,body,idempotencyKey,token,replyTo}`，不可更改文章。
- POST `reports` → `{messageId}`，不因举报数量自动隐藏。

统一响应 `{ok:true,data}` 或 `{ok:false,error:{code}}`。429含 Retry-After；所有响应private/no-store。不返回风控标识、原始IP、密钥、内部路径或异常堆栈。来源只能来自当前激活公开manifest，不能让请求传标题/URL。版本切换无法校验时旧来源标题链接不回退；文章筛选查询503，关联新提交停止。

私有 `/internal/guestbook/`：Bearer GUESTBOOK_SERVICE_KEY；GET threads/reports/replies，POST manage/reply。nginx绝不转发此namespace。浏览器只请求原owner API的 `/api/guestbook-admin/`，后者验证既有session/origin/CSRF，再用固定loopback端口和白名单路由代理；不转发cookie、不接受任意目标URL。

管理操作：delete清除正文昵称保留占位；hide隐藏/恢复整个讨论；block按消息关联的24h有效风控标识临时封禁7日；enabled关闭/恢复匿名主留言、回复、举报。只有私有reply接口可赋予站主标识。第一版没有游客修改/认领权限。

## 资源与隐私

正文1–1000 Unicode码点，昵称1–30，单请求16KiB，保留换行/表情，拒绝非法类型/控制字符/未知字段。每IP成功写入2次/分钟、10次/小时，全站20次/分钟、1000次/日。入口写请求10次/IP/分钟、120次全站/分钟；读取120次/IP/分钟、1200次全站/分钟。入口计数是持久化分钟聚合桶（当前/上一分钟），成功写入按24h独立事件窗口；不能持久化每次阅读事件。

仅受控loopback nginx覆盖的X-Real-IP可信，忽略访客XFF。未来接CDN必须重新核实代理链，否则所有人可能共享错误的限流来源。IP经私钥HMAC作为敏感短期标识，不作为身份：消息关联标识/去重/成功事件/幂等24h，封禁最长7日，举报30日，管理审计90日。消息正文留存至站主删除，默认日志不记录正文、token、原始IP。

最大100000条消息（含占位）、数据库页128MiB、举报5000。超限关闭写入，不能静默清理公开正文；磁盘剩余不足512MiB停止新写入。WAL每分钟有界checkpoint，进程资源/磁盘、日志和备份预算另见运维文档。数据库损坏/锁竞争等错误使用503，不声称成功。

提交幂等键由浏览器随机生成，24h内同键同内容返回原记录，不消费旧验证码；改内容换key，键冲突409。验证码5秒截止、最多4并发，不排无界队列；失败不放行，保留内存草稿并重试，页面切换不保留私人草稿。删除/隐藏后重试不会复活正文。

## 验证

- `npm run check`、`npm test`：输入、真实SQLite、并发幂等、锁/损坏、文章切换、验证码异常、owner桥、真实进程和纯文本视图。
- 依次 `npm run build:static`、`npm run build:public-preview`；后者用已有公开snapshot保留真实文章/媒体，用完整数据检查270000 bytes预算。不要并发构建。
- `postman simulation run postman/simulations/guestbook/guestbook.sim.yaml --port 4399 --output ndjson --no-history`，另一个终端 `npm run qa:guestbook`。默认模拟地址4399，可用 GUESTBOOK_SIMULATION_URL 指定。未登录Postman故未搜索owner mock；mock基于官方Siteverify契约编写，无上传部署。
- 浏览器验收使用真实本地HTTP API/SQLite/owner会话/CSRF及Postman验证服务替身，前端widget为fixture；结果不能证明真实Turnstile通过率。截图和结果在忽略的 `output/guestbook/`。
- 实际开启前仍需真实token成功一次、同token换幂等键重放失败、生产origin/hostname匹配、桌面/手机/国内网络/内置浏览器样本。dummy-token仅可证明secret有效，不能替代这些检查。

部署候选、真实内核限额验收、备份调度和回滚门槛见 [GUESTBOOK_OPERATIONS.md](GUESTBOOK_OPERATIONS.md)。同机不能隔离带宽打满或整机故障；不承诺验证码消除真人垃圾内容。
