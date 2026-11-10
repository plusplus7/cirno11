# Design

## Context

见 [proposal.md](proposal.md)。2026-11-08 20:20–20:21 北京时间，SRE 经用户授权只读 SSH 检查得到以下基线；这是当时观测值，实施前必须复查：

| 项目 | 线上基线 |
| --- | --- |
| CPU / 内存 | 1 vCPU；808 MiB RAM，MemAvailable 510 MiB |
| Swap / 根盘 | 1,023 MiB swap，使用 72 MiB；根盘 20G，已用 93%，剩余 1.6G |
| 现有日志 | 10-29 至 11-08 部分数据共 36,760 条，解压 7.11 MiB、存储约 720 KiB |
| 增长 / 轮转 | 通常每日 1,400–3,400 条、0.27–0.66 MiB；峰值 10,423 条、2.09 MiB；daily / rotate 10 / compress |
| 权限 | API User=admin；admin 已通过 ACL 读取 nginx 日志；owner 目录 0700、可写 |
| 采集缺口 | 全局日志混合 80 跳转、主站 443、42376 反代；无 host/端口/耗时；媒体不记日志 |

无关 kyrinbox 站点显式关闭访问日志，不应再声称已证实混入该站流量。主 API 的 systemd MemoryCurrent 约 65 MiB，node RSS 约 109 MiB，口径不同不可相加。GoAccess 尚未安装，实际版本和解析峰值尚未测量。

现有后台是异步加载的 React `AdminApp`，Express `/api` 已提供 owner session 鉴权。API 通用响应设置 `X-Frame-Options: DENY` 与 CSP。生产安装及 nginx/systemd/logrotate 操作遵循 [SRE 角色](../../../../resources/SRE_AGENT.md)，由专门 SRE 和有权限的操作员执行。

## Goals / Non-Goals

**Goals:**
- 为站主提供可复核的 IP、路径、状态与流量诊断；所有可见数据注明口径及新鲜度。
- 把计算移出 HTTP 请求生命周期，设置小 VPS 能承受的明确上限。
- 复用后台登录；发布与诊断任务互相独立，失败可保留上次结果。

**Non-Goals:**
- 第一版不做实时 WebSocket、GeoIP/ASN、独立账号、数据库、容器或第三方跟踪脚本。
- 不统计真实人数、停留时间、完整阅读轨迹；不提供任意历史时间查询、原始日志下载或逐 IP 全路径追踪。
- 不补算来源不明的历史日志；不自动清理磁盘上的旧 release、媒体、内容或无关服务。

## Decisions

### 1. GoAccess 定时 JSON 输出，后台使用原生组件

推荐每小时运行一次，生成 JSON 后退出，再规范化为稳定的项目快照。后台只读取快照，不执行二进制。JSON 使用固定 GoAccess 版本和显式日志格式，不依赖软件包默认配置；安装前检查系统兼容性及依赖占用。

备选方案：原生 HTML 报表经鉴权后在新窗口/iframe 展示，实现界面工作少，但存在额外脚本、CSP、frame 策略和日志内容渲染审计成本；实时模式还需要常驻内存与 WebSocket 鉴权。选择 JSON 可沿用后台交互与转义机制，并保持现有安全头。

第一版不承诺 GoAccess 不提供的交叉查询。保留完整 IP，默认每面板 Top 200，支持运维配置至最多 1,000；快照包含 `limit` 及是否达到上限的标志，达到上限时保守提示“最多显示 N 项，可能有更多”，总量不按截断列表相加。

### 2. 主站独立日志，不导入历史全局日志

在实际主站 HTTPS server 内覆盖 `access_log` 为 `/var/log/nginx/cirno11-access.log`，不增加第二条重复写入。其他 listener、站点、TLS、缓存和媒体的现有行为不变；`/media/` 继续不记日志，页面明确说明。

新格式记录时间、经信任边界确认的 client IP、method、去查询参数的 URI、protocol、status、body bytes、request time、UA；仅保留无查询参数的来源信息或省略 referrer 面板，不能把完整 SAS 等查询复制到新日志。使用正确转义并以 IPv4/IPv6、引号、异常 UA fixture 验证 GoAccess 格式。直连 nginx 时使用连接 IP；仅存在经核实的 CDN/代理时配置其受信网段，不信任客户端任意 XFF。

计入机器人、后台、发布验证等真实请求；仅排除 `/api/traffic-diagnostics` 及其子路径，避免查报表本身污染数据，排除规则写入元数据。新日志沿用每天轮转、10 份压缩归档并设置权限与 reopen；核实轮转后 ACL 仍满足任务读取，不放宽给所有用户。

不从旧格式猜测主站来源。第一周显示正在积累的有效覆盖范围。日志总量不等于读者数量，SPA 导航、缓存、重定向等影响必须可见。

### 3. 有界地重新分析窗口，避免持久化累计状态

数据范围是 Asia/Shanghai 当天及前六天，包含当前日的部分请求。按日志中的真实时区解析，再按北京时间选窗；`windowStart` 与 `dataThrough` 分别记录，不声称截至生成瞬间的日志全部读到。

每次枚举专用 active + rotated 日志，以文件身份去重，对当前文件捕获读取长度。流式读取和解压，禁止把所有日志整体装入 Node/Python 内存或写长期解压副本。轮转采用 rename/reopen 而非 copytruncate；在轮转边界必须验证输入集合一致，发生无法证明完整性的变化则重试一次或失败保留旧快照。不能因为 gzip 重打包而重复读取同一批记录，也不能全局按行内容去重从而误删合法重复请求。

禁用 reverse DNS、GeoIP 和 UA 明细扩展，去掉查询参数，使用最少必需面板；不使用无限增长的 `--persist/--restore` 数据库。正常情况下每小时重扫仅数 MiB；日后增长导致预算不足时显示受限状态，再单独设计增量分析。

### 4. 资源与磁盘预算

以下为拟定的首版限制，不是已测性能；实施前先在相同约束下试跑，达不到则保持诊断未启用并报告证据，不自动放宽：

| 限制 | 初始值 |
| --- | --- |
| 执行时间 / 并发 | 整个任务最多 120 秒；非阻塞互斥锁，最多 1 个任务 |
| 内存 / swap | 整个分析任务与子进程 RAM+swap 合计最多128 MiB；v1显式combined策略，v2可使用128 MiB RAM+swap0；仅终止诊断任务 |
| CPU | 单解析线程；CPU 配额为单核的 25%，低 CPU/I/O 优先级 |
| 输入 | 每次最多读取 32 MiB 解压后日志；超过则失败，不发布悄悄截断的数据 |
| 输出 / 工作区 | 单个规范化快照最多 5 MiB；诊断产物、临时文件与状态合计最多 32 MiB |
| 启动磁盘门槛 | 所在文件系统可用空间至少 512 MiB，否则跳过并报告 |
| 数据保留 | 仅最新成功快照、固定大小状态文件和一次有界临时生成；无历史报表累积 |

使用 systemd oneshot + hourly timer，配置适用于实际 systemd/cgroup 版本的限制。若旧系统无法可靠强制资源上限，禁止以无限制 cron 替代；先提供兼容且已验证的限额方式。日志轮转不是硬配额：daily / rotate 10 只能限制时间和归档数量，仍须记录增长、监控磁盘并在运维文档中明确这一点。

站主在root包交付后明确采纳现有VPS兼容模式，修正此前“必须严格禁swap”的约束：在cgroup v1中，`memory.limit_in_bytes`和`memory.memsw.limit_in_bytes`均不超过134217728，且`memory.use_hierarchy=1`，由内核限制整组RAM+swap合计；不把相等的memsw/memory限额描述成swap0。只写诊断unit自己的memory/CPU cgroup，不改祖先、全机swap或启动方式。缺少swap accounting、合计峰值、OOM计数或层级记账时仍拒绝运行。

策略通过root所有的EnvironmentFile显式设置 `TRAFFIC_RESOURCE_POLICY=memory-swap-combined`，新root包的plan/env默认采用站主已选择的策略；guard未配置时保留 `strict-no-swap` 默认值，v1 strict仍拒绝。v2即使选择combined也可继续使用memory128MiB+swap0的更强限制。指标区分RAM峰值与RAM+swap合计峰值，输出resourcePolicy及合计上限，不在v1声称swap禁用。

root预检仅判断控制器、记账功能与所需指标可用；不得要求root登录会话已经被限制为128MiB，也不得以平台capable代替unit限额验证。unit的verify必须检查实际内核限额、层级记账及CPU配额，之后才允许分析。新策略和新unit仍需实际受限运行验收，平台兼容不等于已启用成功。

实施审查修正：systemd 239 的启动/停止超时会对每条 control command 及信号等待阶段重新计时，不能把 `TimeoutStartSec + TimeoutStopSec` 当作整组总时限。当前 unit 为两个 Pre 和一个 Start 各分配 20 秒，四个可能的停止/最终信号等待和两个 Post 各分配 5 秒，保守配置总预算 90 秒，留 30 秒余量；明确禁用重启、watchdog 和 notify 扩展。该计时推导基于 v239 状态机，新增阶段必须重新证明预算。

站主随后明确要求“不用测试oom 超时”，取消故障注入及专用VM前置门槛。资源限制保持不变；改为在实际VPS经原始unit单次受限试跑，核对guard真实限额、整组峰值、耗时、输入输出、工作区和磁盘预算，成功及API鉴权回归后才启用timer。未执行的故障注入记为站主豁免，不计作测试通过。

内存限额覆盖解压、解析、规范化全部子进程；包括试运行在内必须防止并发，并记录整组峰值、耗时和输入输出体积。不能拿官方 benchmark 推算本站峰值。日志轮转后不额外保留副本。

### 5. 私有快照、API 与失败状态

产物目录 `/var/www/cirno11/owner/traffic` 保持 0700，文件 0600，路径由配置固定而非由请求指定。一次成功快照封装元数据、面板、schemaVersion 和生成标识，写同目录临时文件、校验大小及结构后原子替换；临时失败不得破坏旧文件，启动时清理仅本任务拥有的遗留临时产物。

独立的有界 `status.json` 原子记录最新尝试（success / failed / skipped）、时间和脱敏原因；OOM/超时等非正常退出由调度器的失败收尾机制更新状态。旧快照和任务状态以生成标识关联，避免时间混淆。前端根据成功快照年龄超过 2 小时标记 stale；计划未启用、尚未生成、成功空数据、读取失败/数据损坏均有不同状态。

新增 `GET /api/traffic-diagnostics`，在现有 ownerOnly 中间件后注册。建议响应稳定封装：可用性、最后尝试、快照元数据及规范化面板。未登录或过期返回 401；没有快照是已鉴权的明确空状态，不能返回伪造的零流量；意外读盘错误返回脱敏失败。所有响应包括错误为 `Cache-Control: private, no-store`，不泄露内部路径、原始 URL、查询或 IP 到应用日志。

快照只经 API 返回，既不被静态构建拷贝，也不通过 nginx alias 或 `/media` 暴露。GoAccess 输出按不可信输入验证，日志派生字符串通过 React 文本节点展示，不使用 innerHTML。后台切换到标签时加载、提供“重新读取报表”按钮（只读取、不生成）；退出登录清空状态。公开页面不加载诊断模块或数据。

### 6. 展示与验收口径

顶部展示“最近 7 天（北京时间）”、实际覆盖起点、数据截至时间、上次生成时间和新鲜度。概览为请求数、近似访客、记录的响应字节及错误请求数；下方是按天趋势、IP 排名、热门路径、状态码和错误路径，耗时统一为毫秒。GoAccess 的访客口径（IP + 日期 + UA）需标注，不等同跨日去重人数。

展示上限提示及数据覆盖说明：媒体未采集、机器人/站主/测试可计入、缓存/SPA 导航不等于页面阅读。错误路径来自同一数据集状态筛选，若固定版本不直接提供对应面板，使用同一有界输入补充聚合并纳入整组预算；不能按路径名猜测错误。

### 7. Root 操作员交付包

按站主后续要求，补齐可离线审阅的 root 操作员包。包内包含固定版本 GoAccess 的目标 ELF、操作员入口、既有 nginx planner 及其依赖、生成器/guard、unit/timer 和轮转配置；清单逐文件记录 SHA256，外层归档另给 SHA256。目标二进制在本地构建，不向小 VPS 安装编译工具链；不通过脚本临时下载未核实版本。

用户先将归档复制到 root 所有的私有目录并校验外层 SHA，再解包。操作员入口提供 preflight、plan、apply、verify、rollback：preflight只读检查版本/架构/依赖、权限、资源及运行能力；plan生成root私有候选、差异、源哈希及统一plan哈希；apply必须显式匹配该plan哈希，并重查包清单、源配置漂移和root所有权。仅安装诊断相关文件，不改发布指针、内容、媒体或用户密码。

apply默认保持诊断service/timer关闭，保留原始配置和受控回滚状态，失败恢复自身修改；verify不以文件拷贝成功替代nginx验证、轮转无重叠和资源守卫验收。回滚只还原已记录且未漂移的诊断相关文件，保留原日志和owner数据。生产应用/API部署与最终启用仍受原验收门槛约束。用户已采纳RAM+swap合计128MiB兼容策略；不授权脚本迁移宿主cgroup、关闭全机swap或重启主机。旧strict包标记过期，新包必须重新生成清单/外层SHA并在新staging交付，不能覆盖旧包冒用旧校验值。

站主要求在VPS提供单一入口后，增加独立bootstrap，不改已审查combined归档。入口本身先复制root所有私有文件并对照独立SHA核验，再执行。入口固定归档路径/SHA及root工作目录，以有界、非阻塞、nofollow方式读取常规文件；只允许平面常规成员、固定清单、有限文件/总量，不允许链接或路径越界。可信解包后复用operator完成preflight、plan、展示差异、TTY输入APPLY、按实际planSHA应用及verify；不自动启用timer或发布API。已有bundle/plan只校验不盲覆，失败保持可回滚状态，单入口的rollback仅指向本次固定root计划。

## Risks / Trade-offs

- 磁盘已用 93% → 设置启动门槛和产物上限；后续磁盘清理另行授权，不在此变更中自动删除。
- 扫描攻击使唯一 URL/IP 激增 → 输入、内存、输出和时间限额，失败保留旧快照并显示原因。
- 初期不足 7 天 → 记录 collectionStartedAt，明确有效覆盖，不导入混合历史补数。
- GoAccess 版本/JSON 字段差异 → 固定支持版本，fixture 验证及版本检查，未知格式不发布。
- Linux 版本可能限制 cgroup 能力 → 开启调度前实测，不把纸面配置当资源约束已生效。
- 日志中的敏感数据和注入 → 采集时去查询，输出白名单，错误脱敏，私有存储和鉴权，UI 纯文本。

## Migration Plan

1. 本地实现并验证任务、API 和后台；准备 nginx 精确差异、轮转、受限 oneshot/timer 和操作文档，不直接套用示例 nginx 全量文件。
2. SRE 复查 RAM/磁盘、OS/包和 systemd/cgroup 能力、权限及真实代理链，记录版本和待执行命令；软件安装和生产配置在明确授权后进行。
3. 有权限的操作员备份并仅修改主站日志，执行 nginx 配置验证后 reload；验证访问主站、其他入口及轮转后的文件权限，记录采集起点。
4. 部署后台/API 并先保持调度禁用。使用原始受限任务试跑实际日志并核对真实限额及本轮资源指标；站主已豁免OOM/超时故障注入，不将其或独立VM列为前置门槛。失败保旧保留既有本地回归检查，不向公开静态目录上传产物。
5. 验证匿名/过期拒绝、已登录展示、公开路由和现有后台功能，再启用 hourly timer。记录峰值、耗时、产物体积、当前 release 和配置备份位置。
6. 回滚先停 timer/任务，再按部署流程回退应用及精确日志配置；保留原始日志与 owner 数据，不删除无关文件，不修改内容或擅自切换 release。恢复日志配置需要 operator 验证及 reload。

新增 `resources/TRAFFIC_DIAGNOSTICS.md` 保存实施后的命令、版本、限额验证、轮转、排错与回滚，从 AGENTS.md 资源地图链接。研究来源：[GoAccess FAQ](https://goaccess.io/faq)、[GoAccess manual](https://goaccess.io/man)；包功能以部署时核实的版本为准。

## Open Questions

- OS 软件源可获得的 GoAccess 版本及依赖大小，待 SRE 安装前确认。
- 在受限运行环境中的实际峰值内存、耗时及标准面板可用性，待试运行记录；不影响上述预算与失败行为契约。
