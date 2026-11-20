# 实施与验收记录 — 2026-11-10

分支 `feature/unified-guestbook`，基线48238e9。此记录与 tasks.md 一起区分本地完成、真实服务探测和生产/设备验收，不把候选配置当作已经部署。

## 交付范围

- 独立loopback Express留言服务与私有SQLite、普通/文章主帖、平铺回复、稳定讨论/深回复定位、范围游标分页。
- React异步留言页/文章底部，纯文本与换行表情，交互时加载现有Turnstile widget，失败留草稿及幂等重试。
- owner session/origin/CSRF管理代理、私有Bearer协议、站主回复、完整回复分页、删除/隐藏/恢复/举报/封禁/关闭提交。
- 持久化分钟聚合限流、有限并发Siteverify、事务成功写入窗口、存储/低磁盘预算、清理/checkpoint、迁移前快照、一致性备份和拒绝覆盖的隔离恢复。
- nginx/systemd/资源闸门/preflight/回滚候选及仓库资源导航。没有连接或修改生产，没有启用timer、部署、推送或新增真实widget。

## 新鲜验证

| 验证 | 实际结果与范围 |
| --- | --- |
| `npm run check` | Node22.12下类型检查通过 |
| `npm test` | 40文件、424测试通过；包括29项guestbook测试，非仅新模块局部通过 |
| SQLite smoke | 本地隔离Node22.12 / ABI127 / Darwin arm64，better-sqlite3固定12.11.1 / SQLite3.53.2，真实建库/事务/备份恢复通过；不代表目标Linux x64验证 |
| `npm run build:static` → verifyRelease → `npm run build:public-preview` → verifyRelease | 按顺序运行均通过；公开snapshot含36篇真实文章，完整预览初始JS265626bytes，小于270000；保留原文/媒体引用 |
| `npm run qa:guestbook` | Chromium真实本地HTTP/API/SQLite与owner登录/CSRF代理通过；Turnstile widget是UI fixture，Siteverify走Postman本地替身 |
| Postman真实HTTP故障模拟 | 正常成功、token重放、错误host、无效token、HTML502、6秒延迟；失败不写库，超时在6500ms内结束 |
| `GUESTBOOK_DOCKER_TESTS=1 python3 -m unittest discover -s scripts/ops -p 'test_guestbook_*.py'` | 22项通过，包括运行时版本/平台/ABI闸门、隔离Linux真实nginx、v2 OOM/CPU throttling/pids耗尽；无宿主/生产资源修改。运行时版本闸门已验证 |
| OpenSpec | `openspec validate --all --strict` 13项通过，change严格校验通过 |
| diff/secret | diff检查通过；真实secret从误放的受跟踪示例移入忽略的0600本地env，示例仅留空桥配置；未打印或提交secret |

命令使用忽略的 `output/guestbook-runtime/node-v22.12.0-darwin-arm64/bin` 在PATH首位，不改系统Node。当前机器默认Node27不能加载Node22 ABI的原生二进制。尝试新主版本13.0.3时独立最小进程出现segfault，已定位为该本地运行时/分发组合并放弃；改用12维护版12.11.1后smoke、完整测试和浏览器均重新通过，未将崩溃结果算作测试成功。

## 浏览器证据

输出在忽略目录 `output/guestbook/{desktop,mobile,zoom,admin}.png` 与results.json，已实际查看桌面/手机截图。

覆盖：独立页直接访问/Back/Forward/空状态；文章A来源和全站同一记录；全站回复回到原文章；原文阅读不依赖留言服务；HTML/script/event/URL字符串作为文字，无注入DOM/攻击资源；验证失败保留草稿并重试；手机390px普通单行导航及200%字体放大无横向溢出；键盘label/Tab/focus与状态提示；真实owner登录及后台文字输出；隐藏打开的permalink后刷新清除正文；暂停旧回复响应、删除后刷新、再释放旧响应不能恢复旧正文且展开按钮恢复可用。

本地测试不声称原生浏览器菜单缩放/真实屏幕阅读器、国内网络、手机硬件或微信内置浏览器验收。

## 审阅发现与修正

- 对每次GET保存24h风控事件可耗尽DB：审阅者以1MiB预算复现3742请求即SQLITE_FULL；改为仅当前/上一分钟的索引聚合桶，5000次低频读回归仍可读写。
- permalink失败刷新保留隐藏正文、旧回复异步响应恢复删除内容：实际浏览器回归复现，改为失败清空与generation作废；失效加载也重置busy。
- 管理只能查看前三条回复：增加有界私有回复查询/后台分页；owner重试保留幂等键。
- 备份未保留512MiB安全余量：CLI增加余量+128MiB快照预算，隔离恢复检查integrity/FK且拒绝非空目标。
- 初始JS270700bytes超预算：设计补充文章阅读增强异步加载，等待期间展示既有安全正文，预算不放宽；新完整内容预览265626bytes。
- source HMAC清理对齐24h；公开manifest按验证后的release realpath+stat缓存；清理提交后才更新下次执行时间。

请求了独立安全审阅，最后复核无剩余Critical/Important；审阅者独立运行27项guestbook测试通过（之后新增持久化清理和备份CLI测试已纳入424项完整结果）。SRE候选及受限root资源helper也经审阅，未发现提权路径；不是生产安全认证。

## 真实Turnstile与现有widget

用户提供公开sitekey `0x4AAAAAAF69HXGeC5sjtUal`。按 https://developers.cloudflare.com/turnstile/spin/prompt.md 的existing-widget方向处理，没有创建/替换widget或变更clearance/domain。用户自行提供secret后，安全迁移至忽略的 `.env.guestbook.local`（TURNSTILE_SECRET_KEY）。没有运行secret-bearing Wrangler getter或写云端secret。

固定官方Siteverify的真实dummy-token探测：HTTP200，invalid-input-response且没有invalid-input-secret，证明secret有效；不证明真实token/hostname/action成功。真实secret未进入Postman/mock/浏览器fixture。

2026-11-10复核 https://developers.cloudflare.com/turnstile/plans/：免费版不限验证次数，最多20widget，每个10hostnames；主机和备份成本另计。

## 未完成与实际阻塞

- **1.1 目标兼容性**：已完成本地隔离驱动/事务/备份spike；未获本轮生产SSH/preflight操作确认，也没有目标Linux x64驱动运行证据。历史Node22.12/systemd239/CentOS8记录不能替代当前核实；本地CentOS8 amd64镜像在现有Docker环境exec-format失败，未安装binfmt或改宿主。需获准的目标清单和兼容隔离运行证据后勾选。
- **6.5 真实预览/设备验收**：secret有效但真实widget域名清单、受保护预览后端的新鲜真实token成功/重放、国内手机与内置浏览器样本未完成。没有可用的已授权部署预览或实际设备/网络条件，不能用fixture或dummy-token替代。保持未勾选。

生产开启前还必须按 GUESTBOOK_OPERATIONS 完成目标实际v1/v2内核限额、实时磁盘、准确CSP/代理差异、专用用户/路径权限、每日备份调度及恢复确认。当前只交付候选和本地内核测试，未上线。应用回滚不覆盖留言DB；同机备份不防整盘丢失。

## 本地试用反馈：留言管理按钮

用户发现管理按钮没有悬停反馈。根因是 `.guest-admin button` 仅有高度，既未匹配公开 `.guestbook` 样式，也未匹配后台已有 `.action-bar` 等按钮规则。修复为独立的后台token按钮样式，包含边框/圆角、手形指针、hover背景与边框、2px键盘焦点、disabled透明度和禁用指针；删除/封禁/隐藏为危险操作，发表站主回复为主操作。

`tests/guestbookButtons.test.tsx` 使用真实Chromium计算CSS：先观察到cursor为default的失败，修复后hover颜色/边框变化、Tab焦点和disabled悬停不变化全部通过。类型检查、41文件/425项完整测试与完整36文章预览构建通过。本地3000静态预览已更新，后台/留言4100/4101进程保持运行，未改变验证或权限行为。

## 本地试用反馈：紧凑留言表单

按用户要求移除文章来源说明、默认“留下一句话”及免注册说明。文章标题与全站入口同排，正文框下方将昵称与发表按钮同排，减少外边距/内边距及正文框高度；回复时仍保留回复对象。字段保留屏幕阅读器标签、长度提示与验证/失败反馈。

完整425项测试及类型检查通过，完整公开内容预览构建通过。真实浏览器验收确认三段指定提示不存在、昵称位于发表按钮左侧且中心线差小于2px；390px和大字布局无横向溢出，键盘顺序更新为正文→昵称。提交、回复、草稿重试及权限/故障流程均通过（验证码仍为测试替身）。补齐局部sr-only样式，避免不可见标签占位导致昵称与按钮错行。最终布局更新后另跑4项视图/交互测试和verifyRelease通过。本地3000预览已重新构建。

## 2026-11-10 部署审查：中断备份的原子发布

审查发现直接写最终快照文件名时，进程中断产生的半成品会被后续轮换当作完成备份。重新打开任务2.4，先更新design/spec，再补真实CLI故障测试：在16MiB备份创建文件时SIGKILL，原实现留下第四个最终文件；持有真实POSIX锁时原backup CLI仍成功。两项RED均已观察。

修复为同目录唯一pending→将私有副本收束为DELETE journal单文件→只读integrity/foreign-key检查→文件fsync→原子rename→目录fsync→仅轮换完成文件。独占内核锁下回收中断pending及sidecars；backup/restore共享锁。Node持有锁文件描述符，通过Python3隔离模式fcntl对子进程继承的同一open-file-description加锁，辅助进程退出后仍由Node描述符持锁，SIGKILL由内核释放；不使用残留PID锁或长期启动包装。

首次GREEN检查发现SQLite备份保留WAL模式，只读校验会遗留pending-wal/shm；真实临时DB探测证实该模式，增加私有副本journal_mode=DELETE收束后解决。独立reviewer未发现Critical/Important，独立4/4备份/运行时测试通过。fresh完整42文件427测试、npm run check、OpenSpec strict通过。目标Linux实际新CLI与每日在线调度/隔离恢复证据仍由SRE补充后才重新勾选2.4。

日常备份采用独立有界在线unit，不增加root停启业务协调器。业务128MiB与备份128MiB合计最大256MiB，运行前核实可用内存384MiB、磁盘640MiB、诊断任务未运行；保留业务可用性及既有成功快照。完整上线及回滚记录由本轮SRE交付文档链接，不以本地测试代替生产证据。

目标实际验收已补齐：`output/deploy/20261110-guestbook-072453-dirty/online-backup-first.log`记录生产独立online unit四次success与三份0600完成快照，业务每次前后保持200且匿名关闭；`target-snapshot-cli-verification-final.log`及对应Python断言脚本记录目标128MiB临时unit中三条真实SQLite消息的四次备份/三份轮换、Node继承FD+系统Python3.6-I真实flock竞争、仅本次holder进程组SIGKILL后的内核自动解锁、pending/sidecars回收，以及NEW隔离恢复后的DELETE单文件、integrity/FK、三条消息和closed setting。任务2.4据这些fresh证据重新勾选。

目标运行时1.1同样完成：CentOS8 x64/glibc2.28，实际root-owned Node22.23.4/ABI127（路径名称22.12不能当作版本证据）。官方12.11.1 ABI127预编译依赖GLIBC2.29失败已保留，隔离解包CentOS签名GCC11/Python39后编译同12.11.1/SQLite3.53.2；编译工具及环境不进入最终runtime，原生加载和128MiB内的磁盘事务、重启、备份、恢复均通过。宿主系统库/Node/Python未升级。6.5仍无真实新鲜widget token/重放与手机国内网络/内置浏览器样本，不能据此开启匿名提交或声称整个change完成。

## 2026-11-10 目标崩溃元数据的密钥边界修复

首次npm包装启动的三次受限失败试验没有持久core，但真实collector在COREDUMP_RLIMIT=0时仍把guest服务的Turnstile/service/IP环境值写入COREDUMP_ENVIRON。未涉及owner ADMIN/SESSION/GITHUB；admin和guest真实身份可读匹配记录均为0，仅root可读，无公网泄露证据。不能以COREFILEnone或LimitCORE=0声称从未记录秘密。

暂停切换并重开3.4后，先更新design/spec，再观察private-file四项RED：生产JSON未读取、secret环境被接受、owner独立文件未读取、owner生产直接secret环境被接受。修复为有界O_NOFOLLOW/O_NONBLOCK普通私有文件读取，生产guest只接收非敏感CONFIG_FILE路径，九项字符串JSON进入局部配置对象，不写入process.env；owner只读独立service-key文件，也不写入环境。生产拒绝直接secret或guest继承的owner凭据环境。额外FIFO子进程真实超时RED→非阻塞open后拒绝特殊文件GREEN，避免fstat前阻塞。独立reviewer未发现Critical/Important；fresh完整43文件432项测试与类型检查通过。

目标新guest进程的/proc环境只含八项非敏感名称，secret/owner名称计数0；root:guest JSON0640/目录0710，guest可读不可改不可列目录、admin不可读；root:admin独立owner-key0640/目录0710，admin可读、guest不可读，均无额外ACL。服务/IP密钥已轮换，Cloudflare密钥未轮换。

历史记录保全：仅含三记录的8,388,608-byte封闭journal归档移除ACL并收紧root:root0600，前后SHA256相同`f0d677576821ae3c6cd04d2e9786633684a9c10f722957d506d9c2c1ee4d2f39`，其他归档/新current策略不变，无删除。该归档仍含当时Cloudflare secret，属于明确的root-only历史残留；不能声称已轮换或完全不存在secret日志。

`privacy-canary-actual.log`与`run-privacy-canary.py`记录同一目标collector的独立128MiB测试单元：synthetic父PID38867、子PID38927均实际读取测试私有配置后SIGABRT，两个真实journal记录markerCount0、forbiddenEnvironmentCount0、rlimit0、无COREDUMP_FILENAME/COREDUMP字段，文件系统未留下对应core。真实guest服务没有被abort。独立reviewer复核实际脚本/记录、文件权限和最新切换脚本后未发现剩余Important；3.4据新行为前向验收勾选，不把历史例外抹除。新owner桥/namespace及fresh seal/preflight仍为正式切换前置。

## 2026-11-10 授权生产激活与公网验收

正式release `20261110-guestbook-072453-dirty`已激活，维护解除，原app/current/ledger/nginx和依赖保留；主SRE的真实权限/资源/接口/CSP/备份调度及回滚命令见[生产部署与回滚记录](../../../../resources/DEPLOY_2026-11-10_GUESTBOOK.md)。新FILE-key owner4010旁路、rename后namespace与私有配置角色检查均通过后才fresh seal和切换。后台API与guest服务均健康，仅loopback监听，guest及每日onlinebackup timer启用，匿名enabled=false。

Main-agent独立公网Chromium验收通过：1440/1100px居中、滚动收起/左边缘展开、键盘章节焦点、390px目录无溢出，normal/reduced motion均通过；全站留言板桌面/390px、实际closed配置、no-store、private404/owner401及未交互验证码零加载均通过。本地fresh43文件432测试、类型检查、OpenSpec strict、diff检查与候选源码real-secret扫描0匹配。真实新鲜Turnstile token/重放、国内真实手机/内置浏览器仍未完成，不拿这些浏览器布局检查替代6.5，整个change不归档。

## 2026-11-19 Turnstile 只读复验

公网 Chromium 检查了 1440px 和 390px 两种宽度。聚焦留言框前无 Cloudflare challenge 请求，聚焦后真实 Turnstile 脚本载入并提供渲染接口。两次均未提交留言。390px 使用桌面 Chromium 的窄视口。本次记录在 `output/archive-acceptance/turnstile-public-readonly.json`，6.5 仍需授权预览中的真实令牌成功与重放验证，以及国内设备和内置浏览器样本。

## 2026-11-20 站主线上实测

站主在线上留言板实测 Turnstile，报告桌面、手机、国内网络及内置浏览器均工作正常，并明确确认任务 6.5 通过。以这次生产实测作为原定预览设备检查的验收依据。令牌重放已有 Postman 模拟验证。此次没有采集真实令牌重放、通过率、延迟、留言写入结果或额外的价格与域名配置复核。
