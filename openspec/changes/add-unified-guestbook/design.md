# Design

## Context

动机见 proposal.md。当前 React/Rsbuild 生成公开静态站点，Express 为 owner-only API，入口仅绑定 loopback；文章来自本地/GitHub，不使用数据库。现有文章渲染允许图片与链接，不适合复用为匿名留言渲染器。后台全局 JSON 上限为 25mb，不能沿用至公开写入入口。生产资源历史上紧张，操作系统/Node/磁盘余量须重新核实；仓库已有未提交工作不得被覆盖。

## Goals / Non-Goals

**Goals:** 统一讨论数据，同机最小权限运行，输入始终为数据，限制攻击造成的资源成本，故障时保留静态阅读，发布回滚不丢留言。

**Non-Goals:** 不建立访客身份保证，不承诺内容自动合规或防住所有机器人，不建设多机数据库，不把当前提案视为部署授权。产品排除项见 proposal.md。

## Decisions

### 1. 同机独立进程和私有 SQLite

用户已选择复用服务器。新增 `src/guestbook/` 服务、独立系统用户，只监听 `127.0.0.1` 的专用端口；nginx 精确代理 `/api/guestbook/`，不修改其他站点或现有 owner API 入口。数据库、WAL、备份、密钥不在静态根、media、app release 或 Git 内。建议持久目录 `/var/lib/cirno11-guestbook/`，最终路径经 SRE 确认。

使用事务、外键、WAL、有限 busy timeout；索引覆盖讨论创建顺序、文章过滤、回复顺序。本地 spike 选择固定 `better-sqlite3@12.11.1`，在隔离 Node22.12/ABI127 上使用 SQLite3.53.2；目标 glibc/ABI 与安装方式仍须核实，不能用本机结果替代目标验收；若不可用，在同一 SQLite 接口边界下选择兼容驱动并记录，不全局升级系统 Node。备份用一致性备份 API，不直接复制活跃数据库文件。

替代方案：giscus 需要 GitHub 登录，不满足免注册；托管存储不符合本轮同机选择；JSON 文件需要自行实现并发一致性；在原 owner 进程开放写入会扩大故障和权限范围。

### 2. 数据模型和文章关联

- `threads`：服务端随机 ID、可空 `article_key`、创建时间、正常/隐藏状态。
- `messages`：随机 ID、thread ID、可空 reply-to ID、昵称、原始正文、服务端 author kind、创建时间、正常/删除状态。主留言是线程第一条；回复均属于同一线程，平铺展示。
- 独立表保存提交幂等记录、限期去重/风控标识、举报、管理审计和关闭提交设置。全部 SQL 参数化；字段名/排序采用固定白名单；约束和事务保证回复对象归属。
- 第一版 `article_key` 使用当前发布 slug 作为不可随意变动的身份键。现仓库没有稳定文章 ID，因此不承诺自动识别 slug 重命名；改标题自动更新，改 slug 默认旧讨论显示来源不可用，未来可通过显式别名迁移，禁止按相似标题猜测。
- 只从当前激活静态 release 的公开 manifest 读取文章键/标题/规范路径，留言用户无权访问 owner 内容存储；该 manifest 以只读方式提供。每次请求先解析受信配置下 current symlink 的 realpath（版本身份），目录身份变更后原子加载该版本 manifest；读取后再次确认身份未变，无法确认则本次 fail closed。新快照完成前不使用上一版本标题/链接：全站关联讨论显示来源不可用，文章过滤查询返回可重试 unavailable，文章相关新留言和回复停止。切换失败不退回草稿数据或旧公开快照；普通讨论仍可读写。
- 创建文章讨论时只收 article key，由后端生成来源；回复根据 thread/reply ID 继承关联，不信任客户端标题、URL、角色、时间、状态或来源。文章下架不删除讨论，隐藏来源标题/链接并关闭该讨论的新回复；恢复相同 key 后重新关联。全站普通讨论仍可提交。

### 3. 查询和前端

`/guestbook` 提供全站讨论入口，文章底部共享讨论组件，以 article key 过滤。根讨论按 `(created_at,id)` 倒序，回复按同键正序，采用游标分页；默认每页 20 条，硬上限 50 条，回复默认预览 3 条。新回复不顶帖。游标严格校验且绑定过滤范围；隐藏线程不暴露子回复，删除消息显示无正文/昵称的占位，回复目标被删除时同样占位。

建议接口：`GET /api/guestbook/threads`、`GET /api/guestbook/threads/:id/replies`、`POST /api/guestbook/threads`、`POST /api/guestbook/threads/:id/replies`、`POST /api/guestbook/reports`。列表只含公开 DTO，不含风控、私有路径或令牌。错误为结构化短消息，不回传内部异常。首版列表全部 `no-store`，不新增 CDN 公共 API 缓存，避免删除后残留；打开的视图在提交/管理成功后刷新，在重新聚焦时有限节流重取，不使用高频轮询。稳定 message ID 提供讨论定位链接。

完整公开内容预览首次构建发现初始 JS 为270,700 bytes，超过既有270,000预算；因此文章阅读增强组件也改为异步加载，等待期间展示已有可信发布文章正文，不阻塞阅读、不涉及留言 HTML。预算验收仍使用原阈值。留言模块异步加载；Turnstile 只在留言表单交互时加载，不影响首页和文章首屏预算。正文通过 JSX 文本节点，CSS `white-space: pre-wrap`、长词折行；不走 Markdown、HTML、自动链接、图片或模板执行。昵称、来源、回复引用、错误和后台使用同样的安全输出。客户端保留内存中的草稿；失败不清空，不永久存储正文于浏览器。

### 4. 低打扰验证与提交一致性

选择 Turnstile Managed、interaction-only；开始填写时运行，过期/失败提示可重试。公开 sitekey 与私有 secret 分离，配置准确 hostname 与 `guestbook-submit` action。服务端固定 HTTPS Siteverify 地址，检查 success/hostname/action，令牌单次五分钟有效；生产缺配置拒绝启动写入，不存在测试绕过开关。验证调用初始 5 秒截止，最大 4 并发、无无界等待队列，失败关闭写入并保留草稿。

请求顺序：入口大小与连接限制 → IP/全局请求限流 → JSON schema/文章/回复校验 → 已成功幂等重试查询 → 并发闸门 → Siteverify → 事务内重查关联、封禁、去重和写入预算 → 原子插入。

客户端生成至少 128-bit 随机幂等键，服务端仅保存键摘要和请求规范化摘要，成功事务保留 24 小时。同键同请求返回原结果，不再次验证已消费令牌；同键异请求返回冲突。并发同键最终仅写一条；未成功请求不永久占用键，失败后用新验证码重试。跨用户重复内容在同一讨论/来源范围内按风控标识与正文摘要短时去重，不以全站相同一句话永久拒绝。站主删除/隐藏后的重试不返回已移除正文。

### 5. 防滥用和数据预算

以下为设计初始值，可配置并须压测调整：请求体 16KiB，昵称 trim 后 1–30 Unicode code points，正文 trim 后 1–1000 code points；允许换行与表情，拒绝 NUL、非必要控制字符和非法字段类型，拒绝未知写入字段。文本不预先 HTML 转义，保留原文以免双重编码。

请求限流使用持久化分钟聚合桶，只保留当前及上一分钟，防止读取风控记录占满内容库；成功写入窗口独立保留24h。入口 POST 请求按可信 IP 限速初始 10 次/分钟，成功提交每 IP 2 次/分钟和 10 次/小时，全站成功写入 20 次/分钟、1000 次/日；读接口另设合理限流和分页上限。仅信任来自受控 nginx 的地址，nginx 覆盖客户端传来的转发头；若未来加入 CDN 必须先核实其可信代理链，不能任意相信 XFF。IP 不等于身份，共享网络可触发限流，错误返回 429 和 Retry-After。

IP 使用私有密钥 HMAC 后作短期风控/封禁标识，默认不存原始 IP，仍按敏感数据处理；风控/去重 24h，临时 IP 封禁最长 7 日，幂等 24h，举报 30 日，审计 90 日。日志不写正文、令牌、密钥、原始 IP。举报去重并限流，不因举报数量自动隐藏以免被滥用。

初始逻辑上限 100,000 条消息（含占位）、数据库页预算 128MiB、报告最多 5,000 条；达到任一上限拒绝新写入，不静默删除公开讨论。SQLite busy、磁盘不足返回 503；进程级资源和卷余量监控另设阈值。WAL 定期 checkpoint、限制长事务，数据库上限不视为 WAL/备份/日志总量限制；运维分别预算 WAL、日志 20MiB、最多 3 份轮换备份，低磁盘阈值初始 512MiB，实际必须结合新探测值验证。

### 6. Owner 管理的信任桥

复用既有后台登录与 CSRF，在原 owner API 新增受保护的管理代理；独立留言进程不读取 ADMIN_PASSWORD、SESSION_SECRET、GITHUB_TOKEN，不解析公众 owner cookie。代理通过 loopback 私有接口使用独立服务密钥认证，该密钥仅由 owner API 和留言进程读取；nginx 明确不暴露私有接口。请求设置截止和大小限制，不代理任意 URL。公开接口忽略并拒绝 author kind 字段，只有私有接口可发布带站主标记回复。

后台通过有界私有回复分页查看所有回复，不只前三条预览；刷新时清除旧数据并作废旧回复请求，防止隐藏/删除后旧响应恢复内容。后台可查看/删除消息、隐藏或恢复整帖、查看举报、临时封禁来源标识、关闭/恢复匿名提交；游客不可按昵称认领或编辑删除。根留言删除保留回复结构，单帖隐藏立即排除全站/文章/回复 API。私有管理无公共缓存，操作写审计；记录只保留动作和内部 ID。关闭匿名提交包含新主留言、回复和举报；阅读不受影响。

### 7. 运维隔离与备份

SRE 单独执行生产工作；root 操作员安装用户、数据权限、systemd 和 nginx，主 agent 整合结果。systemd 限制内存初始 128MiB、CPUQuota 25%、TasksMax 32，配合适用平台的无提权、只读文件系统和唯一可写数据目录；旧 cgroup/系统兼容必须真实验证，不以 unit 文本证明限额。SQLite 文件 0600、目录 0700。管理员进程不直接读写 DB，只走私有协议。

2026-11-10目标故障试验发现旧systemd的piped coredump会在RLIMIT_CORE=0时仍记录初始环境。生产留言服务不得以EnvironmentFile或环境变量接收密钥：仅用非敏感GUESTBOOK_CONFIG_FILE定位root-owned JSON（root:guest0640、父目录0710），有界、拒绝symlink/不安全权限/未知字段读取到普通配置对象，绝不赋值process.env，确保root prestart及tsx/esbuild子进程不继承密钥。生产入口若收到服务/风控/Turnstile密钥或owner凭据环境则安全拒绝启动；开发测试保留环境配置接口。owner桥的新增服务密钥也改为单独root:admin0640文件，由GUESTBOOK_SERVICE_KEY_FILE非敏感路径加载；不让owner读取整份Turnstile/IP配置。保留LimitCORE=0，但必须以隔离synthetic marker在真实collector验证主/子进程元数据无marker且无持久core，不能仅凭unit文本证明。

本轮历史三条root-only崩溃记录已含当时guest密钥，不能声称从未写入日志。保留证据字节及时间/标识，仅将含记录的归档收紧为root-only；不删除混合日志掩盖事实。服务与风控密钥轮换使旧值失效；Turnstile密钥未取得账户级轮换条件时，明确root-only历史残留而不冒称已轮换。新行为通过后记录前向验收与历史例外，两者不能混淆。

每日一致性备份，最长 3 份，备份与业务文件同机不防整机/磁盘丢失；恢复验证必须使用隔离临时目录。快照先写同目录唯一 `.pending` 文件，完成后将该私有副本收束为 DELETE journal 模式的独立文件，再以只读连接检查 integrity/foreign keys，关闭连接并 fsync 文件，再原子改名为完成快照并 fsync 目录；只有完成快照参与轮换。中断残留不计入完成备份，不删除已有成功快照；下次获得独占备份锁后清理本工具的未完成文件及 sidecar，限制残留空间。CLI 使用同一目录中的 POSIX flock 互斥备份/恢复：Node 持有文件描述符，用系统 Python3 的隔离模式 stdlib fcntl 对继承描述符加锁，辅助进程立即退出，锁由原 Node 描述符持有，进程异常退出由内核释放；不依赖易残留的 PID 锁文件。每日使用 SQLite 在线一致性备份，不停止业务进程；业务与备份各有 128MiB 上限，明确两 unit 合计最大 256MiB、CPU 50%、64 tasks，备份前核实可用内存至少 384MiB、磁盘至少 640MiB，且诊断任务未运行。余量不足时安全失败并保留上次快照，不以 root 停启业务作为备份协调手段。备份和恢复不得重叠。

停止新写入后部署向前兼容迁移，迁移前备份；应用回滚保留数据，禁止自动恢复旧备份覆盖新留言。不可逆 schema 迁移需独立恢复方案。停用留言进程或 nginx 代理不改变静态 root，前端显示留言暂不可用而文章完整可读。

### 8. 依赖资料及成本边界

参考 2026-11-10 调研的官方文档：
- https://developers.cloudflare.com/turnstile/plans/ （免费版不限验证次数，20 widgets / 每个 10 hostnames；价格以实施时复核为准）
- https://developers.cloudflare.com/turnstile/concepts/widget/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://developers.cloudflare.com/turnstile/reference/content-security-policy/
- https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html

托管验证码费用与服务器/备份成本分开。不能报告未经实测的通过率、延迟或抗攻击规模。CSP 只增加必要 Turnstile script/frame 源，不用宽泛通配或新增 unsafe-eval；核实 nginx 实际文档响应头，不把 Express API CSP 当作静态文档策略。

## Risks / Trade-offs

- [同机带宽/磁盘/内核共享] → 进程限制减少应用影响，大流量 DDoS 仍需云商/上游防护，非本 change 自动引入。
- [验证码放过真人广告] → 即时公开仍有垃圾内容；保留举报、删除、封禁、关闭提交，不声称验证码完成内容审核。
- [Turnstile 国内网络/插件失败] → 真实网络和设备验收，保留草稿与重试，不失败放行。
- [匿名冒充] → 昵称不是账号，站主标记仅由私有服务生成，不保证同名是同人。
- [SQLite 驱动/磁盘不足] → 目标运行时 spike、磁盘检查、事务和有界失败；不可用时不切换 JSON 文件。
- [slug 改动丢失展示关联] → 第一版明确不可自动追踪，显式迁移才能改 key。

## Migration Plan

1. 本地实现并验证，不连接生产写入；生产缺凭据时写入保持 disabled。
2. SRE 只读核实平台、Node、磁盘、权限和端口，生成精确 diff、资源预算及回滚材料。当前任务不包含实际生产操作。
3. 操作员另行授权后建立权限/存储/备份，启动旁路进程，校验 loopback、公私接口和实际资源限额。
4. 验证 nginx 候选后启用专用代理与最小 CSP；部署公开前端、admin 代理与公开 manifest 读取路径，已有管理/静态发布按原流程保护。
5. 默认在真实密钥 smoke、跨页面线程验证、超时/停机降级、备份恢复和浏览器检查通过后开启提交。2026-11-10 站主另行明确要求使用已配置的同一 Turnstile secret 立即开启匿名发表，批准本轮受控开启例外：已通过的真实资源、隔离、备份与入口门槛保持，6.5 新鲜 token 成功/重放及真实手机、国内网络、内置浏览器样本仍未完成，不冒称通过。验证码失败继续 fail closed，保留立即关闭开关。公网仅做有界拒绝测试，不压测或绕过 challenge。
6. 回滚先关闭新写入，回退路由/前端/进程；保留所有 DB/WAL/备份与管理审计，确认博客和后台正常。

## Open Questions

无阻塞产品问题。实施 spike 决定兼容 SQLite 驱动，SRE preflight 决定端口、绝对路径与经测量的资源阈值；这些不改变对外行为或权限边界。
