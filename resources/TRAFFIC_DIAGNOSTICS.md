# 私有访问诊断

本资源对应 `openspec/changes/archive/2026-11-09-add-private-goaccess-diagnostics`。**站主已采纳当前VPS兼容策略：诊断任务及其子进程RAM+swap合计最多128MiB。cgroup v1必须显式采用memory-swap-combined并核实memsw/层级记账；strict-no-swap模式仍在v1拒绝。** 本地实现/平台capable不等于生产unit已验证或已启用；不用无界cron、迁移宿主cgroup、全机swapoff或升级系统代替任务限额。

站主可自行执行root时，使用[离线操作员交付](TRAFFIC_ROOT_OPERATOR.md)核对包、预检、配置差异与回滚步骤。

## 已调查基线

2026-11-08 20:20–20:21 北京时间只读 SSH：1 vCPU，808 MiB RAM，MemAvailable 510 MiB；1,023 MiB swap，已用72 MiB。根盘20G、93%、余1.6G，inode13%。API User=admin，systemd MemoryCurrent约65 MiB、主node RSS约109 MiB（不可相加）；nginx RSS约10.5 MiB。旧混合访问日志共36,760条，解压7,453,623 bytes，存储736,757 bytes；覆盖10-29到11-08部分数据，不能当作博客专属历史。

实现前再次只读复查：CentOS Linux 8，systemd239-51.el8_5.2，legacy cgroup v1，memory/memsw和CPU控制文件存在；RAM可用518 MiB，根盘余1.2G、95%。GoAccess未安装。admin通过ACL可遍历nginx日志目录、读取日志；API也是admin。部署时必须重新核实，不能把历史基线当实时余量。

v1 的 `memory.memsw.limit_in_bytes == memory.limit_in_bytes` 限制RAM+swap总量，不代表禁止swap；`memory.swappiness=0`也不能禁止global reclaim换出。站主已接受合计限制：combined模式只对诊断unit设memory与memsw各134217728、验证memory.use_hierarchy=1和CPU25%，指标显示合计上限与合计峰值，不声称swap0。strict模式在v1仍返回unsupported-runtime。参考[内核v1内存说明](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v1/memory.html)。

## 统计口径与契约

- 只分析新建的 `/var/log/nginx/cirno11-access.log` 及同名轮转文件；不导入旧 `/var/log/nginx/access.log`。
- 最近7个北京时间自然日含当天，`windowEnd`是本次捕获读取边界；当前active文件按捕获长度读取。gzip/轮转文件身份去重；输入集合变化、文件缩短或归档变化时失败，保留旧快照，不按行内容去重。
- `collectionStartedAt`由操作员在专用采集实际生效后记录。初期不足7天是正常覆盖不足；`dataThrough=null`只用于完整成功但无匹配请求的数据。
- 机器人、站主、发布验证都可计入。近似访客是IP+北京时间日期+UA，跨日会重复；显式启用GoAccess的4xx访客计数。缓存命中和SPA导航可能不发请求，不能等同阅读人数/阅读量。
- `/media/`保持不记日志，其请求和字节不包含；诊断API及其子路径排除。直连记录`$remote_addr`，不相信任意XFF；本变更不添加未经核实的real-ip信任配置。
- 新日志使用JSON转义，不记录查询和referrer。路径从原始`$request_uri`去查询，避免内部重写变为`/index.html`。生成器再做多层解码去查询/片段验证，拒绝控制字符。UA用于访客口径，不进入快照。
- JSON契约在 `src/shared/trafficDiagnostics.ts`。`snapshot.json`只允许固定面板和元数据；IP完整文本、耗时单位ms。Top200可配置1..1000，达到上限保守标记；总量不按截断列表累加。天面板最多7天。
- GoAccess的requests/static/not-found面板划分不能覆盖所有错误路径交叉查询；本生成器在同一受限输入流补充全路径和状态>=400的错误路径归集。GoAccess映射summary/IP/days/status，校验请求数与响应字节一致；拒绝不认识的顶层JSON结构。

## 固定工具版本与预算

支持GoAccess **1.12**，其他版本拒绝。上游源码 `https://tar.goaccess.io/goaccess-1.12.tar.gz`，本地下载SHA256 `3aef5f6d5061decc6fc4946339b3a61b170bd256f80b4e861194b095df83ec86`（下载校验值，不代表独立签名验证）。依赖以匹配目标系统的链接检查为准；不安装GeoIP数据库、容器或实时服务。不在小VPS上临时搭建编译工具链。

| 项目 | 强制边界 |
| --- | --- |
| Execution | Nonblocking lock; original systemd unit 20s start / 5s stop per phase, conservative 90s within 120s; actual bounded VPS single-run acceptance required; owner waived OOM/timeout injection |
| 整组内存 | v1显式combined：memory与memsw各<=128MiB、use_hierarchy=1；v2可memory<=128MiB+swap0；缺记账拒绝 |
| CPU | 25%单核、GoAccess --jobs=1、Nice15、idle I/O |
| 输入 | 解压后累计<=32 MiB；单行<=64 KiB，损坏/不完整输入失败 |
| 输出 | 原始GoAccess JSON及规范快照各<=5 MiB；私有工作区合计<=32 MiB，预留16 KiB状态空间 |
| 磁盘 | 启动时可用>=512 MiB，否则skipped/disk-space |
| 保留 | 最新snapshot/status、一次尝试标识、固定采集起点、锁与一次有界临时文件，无历史数据库 |

`traffic-runtime.py`还要求可读取整组peak与OOM计数；缺少可靠峰值指标也不得启用。运行时限制包括所有解压/聚合/GoAccess子进程；不得只给GoAccess进程设限。报告文件0600、目录0700。原始GoAccess输出和中间文件不提供HTTP下载。失败仅记录固定原因码，不记录原始URL、IP、stderr或内部路径。

## 本地与隔离验证

```sh
GOACCESS_TEST_BINARY=/absolute/path/to/goaccess-1.12 python3 scripts/ops/test_traffic_diagnostics.py
python3 scripts/ops/test_traffic_runtime.py
python3 scripts/ops/test_nginx_traffic.py
```

首次生成器测试14项按缺失实现失败，然后实现后通过；扩展至28项。真实本地编译GoAccess1.12验证IPv4/IPv6、引号UA、4xx/5xx、请求/字节/平均耗时ms、完整成功空数据。其他覆盖跨时区/gzip/硬链接/合法重复行/轮转变化/坏输入/32MiB上限/低磁盘/工作区上限/互斥/写盘失败保旧/私有权限/退出收尾与查询脱敏。审查新增plain和gzip同逻辑轮转名冲突测试（拒绝为rotation），以及异常GoAccess字节/访客/重复键/日期范围测试：完整快照语义校验后才能原子发布，失败保留旧快照。采集marker之前的记录明确排除。真实产物经 `node --import tsx` 调用TS `parseTrafficSnapshot` 和 `parseTrafficStatus` 成功通过。

隔离Linux nginx/logrotate验收：临时`python:3.11-slim`容器安装测试依赖nginx/logrotate/acl/openssl/procps，运行 `TRAFFIC_NGINX_INTEGRATION=1 python3 scripts/ops/test_nginx_traffic.py`，7项全部通过。真实TLS验证IPv4/IPv6、JSON引号和反斜杠、伪造XFF、SPA原始路径、查询不落日志、媒体/诊断排除、其他入口隔离、轮转后active/gzip的admin只读ACL与other无权限。

Linux GoAccess1.12另在隔离容器以 `--memory=128m --memory-swap=128m --cpus=.25` 运行28项生成器测试，全部通过（0.492s）。首次Linux验证暴露GoAccess对当前目录可写的要求，已固定子进程cwd为私有工作区；容器只读挂载仓库可通过。

历史strict旧unit在隔离CentOS8容器用systemd239 `systemd-analyze verify` 通过；旧unit的native Linux systemd+cgroupv2实际验收11项通过，涵盖子进程OOM/超时终止、失败状态、旧快照保留和锁释放。OOM整组peak134,217,728 bytes、OOM事件3、swap0、CPU配额.25；超时整组peak16,871,424 bytes。这不是当前combined策略或修正后90秒unit的真实运行验收；当前策略仍待root实际应用、受限试跑和恢复验收，不能把历史strict证据写成已生产可用。

实际11/11输出与来源：`output/deploy/20261108-traffic-runtime/runtime-tests.combined.txt`、`PROVENANCE.txt`。输出从原实际工具结果session99084/chunk bac830逐字保存，原运行没有落盘capture，未重新运行伪造输出。

测试环境异常：AMD64容器此前可以执行，privileged native systemd basic.target测试后出现`exec format error`；后续非privileged复查CentOS8 `/bin/true`返回255，而native aarch64正常。systemd-binfmt是可能触发点；没有原始宿主binfmt表，无法证明具体注册变化或严格因果，容器namespace可见目录为空不能代替宿主证据。当前无法给出可靠精确的局部恢复命令，应由Docker操作者核实。未修改全局binfmt、重启Docker或修改生产。相关测试容器已清理；不清理共享基础镜像/volume。privileged集成测试只允许专用隔离VM，不能在共享Docker宿主复跑。

## 操作员准备（平台能力已确认，启用待验收）

以下是审阅命令，不是已执行生产变更。生产SSH、软件安装、root配置、reload与部署须依仓库SRE权限规则取得明确授权。root只运行已审核并安装到root所有0700目录的脚本，不能直接执行admin可替换的staging脚本。

1. 复查 `free -m`、`df -h/-i`、`systemctl --version`、`/proc/self/cgroup`、`/proc/self/mountinfo`。使用已核实的静态GoAccess1.12离线包，不安装编译工具链或改变生产软件源。只读平台检查已确认当前v1可支持combined；该结果不要求登录会话受128MiB限额，也不意味着诊断unit已验证。root实际apply后仍需受限试跑及恢复验收，再考虑启用。
2. 优先使用[完整root操作员包](TRAFFIC_ROOT_OPERATOR.md)。若单独准备文件，配置root所有0755的 `/usr/local/libexec/cirno11/`，安装审核后的 `traffic-diagnostics.py`、`traffic-runtime.py`、供轮转使用的 `traffic-operator.py`，及GoAccess1.12到 `/usr/local/bin/goaccess`。API实现独立随正常app发布。代码脚本root:root 0755，配置root所有；不得让admin替换root运行的guard，也不能遗漏轮转helper。
3. `install -d -o admin -g admin -m 0700 /var/www/cirno11/owner/traffic`。创建root所有0600 `/etc/cirno11/traffic-diagnostics.env`：

```ini
TRAFFIC_DIAGNOSTICS_ROOT=/var/www/cirno11/owner/traffic
TRAFFIC_LOG=/var/log/nginx/cirno11-access.log
GOACCESS_BINARY=/usr/local/bin/goaccess
TRAFFIC_PANEL_LIMIT=200
TRAFFIC_RESOURCE_POLICY=memory-swap-combined
```

API进程环境也设置相同 `TRAFFIC_DIAGNOSTICS_ROOT`；未设置时后台显示disabled。只给API读取快照，不从HTTP触发分析。

### 精确nginx差异及轮转

`nginx-traffic.py`依赖同目录 `nginx-loading.py` 的解析器，两个脚本都需保留及审阅。示例中 `<ops>` 是本次审核的root所有目录，`<stage>`是候选与差异存放目录。

```sh
python3 <ops>/nginx-traffic.py plan --source /etc/nginx/nginx.conf --candidate <stage>/nginx.traffic.candidate.conf
python3 <ops>/nginx-traffic.py rotation-plan --source /etc/logrotate.d/nginx --candidate <stage>/nginx.rotation.candidate.conf
```

审阅hash和diff：仅新增http日志格式/URI与排除map，以及主站443单条access_log覆盖。媒体保持off，不改其他listener、TLS、缓存和API代理。旧 `/var/log/nginx/*log` 的轮转通配符会匹配新日志，必须先改为已核实的 `access.log error.log`，避免两条规则轮转同一文件；如出现其他日志，先审阅其归属，不能盲目遗漏。

已授权只读SSH准备实际生产配置候选：`output/deploy/20261108-traffic-preflight/` 包含nginx/logrotate original、candidate和diff（仅本地输出，未应用）。nginx sourceSHA `4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299`，candidateSHA `5ebf8c1a235f2d111bd70c229eb5c3fca782f6e3bad350388b29b15f28957778`；轮转sourceSHA `c129c1b7101d25df8f7b953525eac20a1b81404d6a24232e190f1b500ff03f04`，candidateSHA `193faf746501e7e67055684aec8632df31e1789da88ec25f9eff7471fc1985ab`。正式应用仍须重新读取源文件、审阅diff和hash，不得忽略漂移。

备份旧nginx与logrotate配置到root0700目录。按plan打印的新hash执行：

```sh
python3 <ops>/nginx-traffic.py apply --source /etc/nginx/nginx.conf --backup-dir <root-backup>/traffic-nginx --expected-source-sha <reviewed-source> --expected-candidate-sha <reviewed-candidate>
```

apply内部验证nginx候选、原子替换、reload；失败恢复原配置并重载，必须核查返回结果。logrotate候选和专用 `scripts/ops/traffic-logrotate.conf` 由操作员审阅安装，先运行 `logrotate --debug /etc/logrotate.conf` 检查无重叠。专用create0640、nginx:nginx，新active及压缩归档ACL仅增加admin只读；日志目录已有admin遍历ACL也要再次核实。新版轮转调用root所有的 `traffic-operator.py log-acl`，通过固定目录/文件FD处理ACL，保留原mask，拒绝symlink、硬链接或身份变化；不再以glob/setfacl路径追随日志entry。postrotate通过USR1让nginx重新打开日志，不使用copytruncate。真实nginx目录可以保持nginx所有，可信父目录与FD边界由helper核实，不隐式chown全局目录。

主站和其他入口发送不含secret的测试请求，确认专用日志隔离、路径/query/IP语义及admin可读；对专用规则做经授权的轮转检查。不要输出访客原始记录到交付文档。专用采集实际生效时，以UTC或带偏移ISO秒时间写私有 `collection-started-at`（admin所有0600），此后保留，不猜测为最早可见请求时间。

### 受限试跑与定时

安装service/timer到 `/etc/systemd/system/`，保持timer禁用；运行 `systemd-analyze verify` 后 `systemctl daemon-reload`。**只有已选择策略的guard能验证unit实际限额时才允许分析**，可先手动试跑：

```sh
systemctl start traffic-diagnostics.service
systemctl show traffic-diagnostics.service -p Result -p ExecMainStatus -p MemoryCurrent -p CPUUsageNSec
journalctl -u traffic-diagnostics.service -n 30 --no-pager
```

手动试跑也必须经service，不直接运行Python生成器。v1记录runtime report的 `resourcePolicy`、`memoryAndSwapLimitBytes`、`peakMemoryAndSwapBytes`，并记录RAM峰值、OOM/limit计数、运行时长、source.inputBytes、快照/工作区体积、磁盘余量。不要将RAM峰值冒充RAM+swap合计峰值或声称v1 swap禁用。Owner waived OOM/timeout injection; proceed with an actual guarded single run and verify its metrics; 不得为了成功自动提高预算。完成后台/API鉴权及公开站点回归后再启用：

```sh
systemctl enable --now traffic-diagnostics.timer
systemctl list-timers traffic-diagnostics.timer
```

daily/rotate10只限制时间与数量，不是日志硬磁盘配额。监控日志增长与根盘余量；剩512MiB跳过只保护报表任务，无法保证其他服务不耗尽磁盘。

## 状态、排错与回滚

状态文件记录成功/failed/skipped、固定原因和尝试时间，旧成功快照保持原时间。超过2小时stale；missing与成功零数据不同。状态与快照generationId不同表示最近一次没有产生当前快照。发生OOM/超时由systemd ExecStopPost补记；锁随进程退出释放，临时文件仅在持有锁时清理本任务`.traffic-tmp-*`普通文件。

- `unsupported-runtime`：检查已选择的策略、控制器/层级记账、实际unit限额与peak/OOM指标；strict在v1仍拒绝，combined缺memsw等功能时也拒绝，不能改为无界cron。
- `invalid-input` / `rotation`：检查专用日志schema、gzip、权限与轮转。不能导入旧混合格式、按行去重或发布部分结果。
- `goaccess`：检查固定1.12、二进制依赖与受限fixture；不把原始stderr写入状态/API。
- `input-limit` / `output-limit` / `workspace-limit`：保持旧结果，排查增长、攻击与遗留文件；不自动提高限制或清理无关文件。
- `disk-space`：观察磁盘，清理release/媒体需另行授权；不删除原日志。

回滚先停timer及任务：`systemctl disable --now traffic-diagnostics.timer`，`systemctl stop traffic-diagnostics.service`。确认无剩余诊断进程、公共路由正常，保留owner数据与专用原始日志。按审核备份回退专用logrotate，再执行 `nginx-traffic.py rollback --source /etc/nginx/nginx.conf --backup-dir <root-backup>/traffic-nginx`；其漂移保护拒绝覆盖后续改动。配置回滚由root操作员验证/reload。应用回退按实际部署记录，不能擅自切换release或删除数据。禁用API env可显示disabled，但部署/API重启仍按正常授权流程。

## 当前交付状态

2026-11-08站主已自行执行root bootstrap并提供verify结果：configured、configurationValidated、nginxValidated、rotationValidated、configurationHashesMatch均true，driftCount为0；策略memory-swap-combined，合计预算134217728。服务inactive，timer inactive/disabled；runtimeLimitsValidated仍false。该结果属于操作员提供的配置验收证据，不代表已完成实际资源运行验收。

后台/API已发布至 `20261108-traffic-api-152658-dirty`，API PID27065，仅监听127.0.0.1:4000。公网匿名及过期会话401、已登录200 missing，均private/no-store；公开页面、媒体、内容及完整地图回归通过。部署只增加13个诊断源码/验证文件和一项私有目录环境配置，保留原生产内容与缓存，未启动分析或启用timer。回滚见 `DEPLOY_2026-11-08_TRAFFIC_API.md`。

2026-11-09 00:23:42–43（北京时间）操作员原始unit试跑成功：4.538秒，整组RAM+swap峰值23990272 bytes（约22.9 MiB），合计上限128 MiB，CPU配额0.25，输入21729/输出8016/工作区8288 bytes，磁盘余901488640 bytes；实际限额和锁释放验证通过。SRE独立核对API与磁盘同generation、111请求/12近似访客/623896记录字节/4错误，owner200 ready且匿名/过期401，均no-store。站主已确认实际后台显示正常；agent浏览器工具未能连接，不把HTTP结果当作浏览器实测。

站主已明确豁免OOM/超时故障注入及专用VM前置门槛，其余限制不变。未运行的故障注入记为豁免，不计作通过。操作员已执行[收尾入口](TRAFFIC_ROOT_OPERATOR.md)，正常专用轮转验收通过：归档逻辑121761 bytes等于轮转前active，新active inode改变、admin可读、gzip完整、marker不变。

2026-11-09首轮自然调度已确认成功：北京时间11:00:30触发，11:00:31生成新报表，退出码0。timer LastTrigger与service/attempt/journal同一invocation，status/snapshot/attempt同一generation；实际guard合计128 MiB、CPU25%、RAM+swap峰值24891392 bytes（约23.7 MiB）。新报表472请求、109近似访客、4234015记录字节、9错误；API ready且stale=false，与磁盘一致。匿名401/no-store，公开页面正常。当前timer enabled/active/waiting，下一轮计划12:00:29，服务已正常退出。此证据来自自然定时触发，不是手动试跑；后台点“重新读取”查看新快照。

## 后台与 API 验收

API 通过 `TRAFFIC_DIAGNOSTICS_ROOT` 指定固定私有目录，未配置时 disabled。读取时拒绝公开根目录或其符号链接别名下的快照，拒绝非普通文件、最终符号链接、超限字节、未知 schema、矛盾统计及窗外数据。所有诊断响应含 `private, no-store`，包括匿名/过期 401。客户端查询不参与路径选择，HTTP 不运行 GoAccess、不写磁盘，安全头保持原样。

生产者按 snapshot 后 status 的顺序原子替换，API 对异代做一次有界重读：旧状态不附到新快照，较新失败可与旧成功快照同时显示，不配对的较新 success 标记异常。损坏最新状态不隐藏在旧报表后。后台只按需 GET；“重新读取”不是重新统计。页面每分钟本地重算两小时陈旧状态，不产生定时网络请求；注销/401 卸载面板，迟到响应不会恢复数据。

```sh
npx vitest run tests/trafficDiagnostics.test.ts tests/trafficDiagnosticsApi.test.ts tests/trafficDiagnosticsView.test.ts
npm run check
npm test
npx rsbuild build
```

浏览器：先运行 `npm run dev:frontend -- --port 4198`，再执行 `node --import tsx scripts/qa-traffic-diagnostics.ts`。覆盖 public 初始脚本不加载诊断 UI、标签按需读取、IP/IPv6 完整文本与排序、恶意路径纯文本、空/缺失/禁用/失败/陈旧状态、刷新等待/失败重试、跨两小时陈旧不请求网络、390px无文档横向溢出、401与有延迟响应时注销。已检查 `output/traffic-diagnostics/desktop.png` 和 `mobile.png`；均为合成数据。真实会话与私有文件另由 API HTTP 测试验证。

应用侧验证结果：38项诊断测试、34文件/356项全量测试、类型检查和前端编译通过。构建初始两个JS无诊断UI标识，dist无snapshot/status产物。未将前端编译等同于内容再生成或生产发布；上线任务的真实数据/公网验证仍未完成。生成器独立复核使用本机真实GoAccess1.12，28项全通过；常规runtime 12项含2个专用VM集成跳过，nginx 7项含1个Linux集成跳过，跳过项不能声称本次重跑通过。

Runtime acceptance: historical OOM/timeout evidence used an older unit and cannot count as current evidence. The owner now explicitly waived fault injection; task 2.5 uses actual bounded VPS single-run checks. If privileged injection tests are requested in future, they still require an exclusively dedicated disposable native Linux VM, never shared Docker Desktop.

## 已采纳的合计预算兼容模式

站主已明确采纳 `memory-swap-combined`。新root包在plan、env、预检与结果里显式写策略和134217728字节合计上限；旧/缺策略的plan不能被新apply/verify误认为已配置combined，必要的rollback恢复仍可执行。guard未配置env时仍默认strict-no-swap，不静默降低原模式。

v1只写自身diagnostic unit：先memory.limit，再memsw.limit，各134217728，要求use_hierarchy=1、OOM未禁用、CPU quota/period<=25%。缺少memsw/合计峰值/OOM计数时拒绝。platform_current只读允许登录memory与CPU路径不同；enforce/verify仍要求受控路径一致，enforce只允许本unit，不写登录会话或祖先。

兼容准备阶段的独立验证：operator31/31、runtime25项含23通过/2专用VM跳过、bundle9/9、真实本机GoAccess28/28；普通nginx7项含1Linux集成跳过。代码安全复审无Critical/Important。当时只读平台probe的limitsValidated=false，不代表后来root真实试跑未验收；最新runtimeLimitsValidated=true及轮转/启用证据见本页“当前交付状态”和OpenSpec实施记录，未把fixture或未运行注入测试当作生产证据。

## 离线地理信息扩展（add-traffic-geolocation）

本地实现为同一 `schemaVersion:1` 快照的可选顶层 `geolocation`，不增加原有五个 `panels` 键。新 API 接受旧快照；旧 API 的白名单仍能读取新快照中的基础报表。地理字段一旦出现，必须通过同代、容量、精度、唯一地区键、全站与已展示 IP/路径计数守恒校验；损坏扩展使快照安全地返回 invalid。页面读取不运行查询进程，不外发访客 IP，也不更新快照。

三类展示是 IP 国家/省市、热门路径来源 Top 3、全站来源地区排行。路径比例分母是该路径全部请求，全站分母是全部匹配请求，均包含未知和未展示地区。定位是网络出口估计，不代表个人住所或人数；VPN、代理、机房和离线库版本均会影响结果。页面显示数据版本及 IPv4/IPv6 构建日期。旧快照未生成地理信息、未启用、数据库不可用与有效查询未知是不同状态；不可用的数量为 null，不伪装成零或全未知。

生成器在 GoAccess 基础报表后释放其中间结构，第二次流式读取本轮已捕获的规范输入。所有请求计入全站，只有最终展示的路径建立地区交叉计数，不能从 Top IP 面板推算。一个批量 C helper 使用文件查询及双向量索引；IP 经私有 pipe 传递，原始 stderr 丢弃。IP LRU 最多4096，地区8192键、路径×地区32768键；一次性 SQLite 使用最多1MiB页面缓存、关闭 journal/WAL/mmap/同步落盘，页数扣除工作区所有现有文件及5MiB发布预留。仅用索引逐键计数和固定大小 heap 排名，不使用可能产生隐藏 spill 的 SQL 排序/分组。统计完成后临时 SQLite 删除，绝不作为常驻数据库。

启动未配置 `TRAFFIC_GEO_ROOT` 时 disabled；`current` 缺失或库/清单/头部/向量/构建时间/hash无效时 unavailable。库启用后 helper、协议、资源、工作区或计数校验失败会使整次任务失败，保留旧快照；不会用降级结果掩盖运行失败。128MiB RAM+swap、25% CPU、20秒分析阶段、120秒整组验收上界、32MiB输入/工作区、5MiB输出及512MiB空闲门槛不变。

固定来源和重建方法见 [geoip README](../scripts/ops/geoip/README.md) 与 `config/traffic-geo-dataset.json`。双库在 root 私有版本目录，通过原子 `current` 固定本轮版本，不进入公开 `/media/`、前端包或分析工作区。更新仍由操作员执行 root，独立新交付不覆盖旧 e112 包/试跑锚点；SHA256清单用于核对交付完整性，不是公钥签名。

本地合成 UI 截图 `output/traffic-diagnostics/geo-desktop.png`、`geo-mobile.png` 已检查桌面与390px、长 IPv6/路径/地名、恶意文本、内部键盘滚动、正确比例、未知状态、无外部查询和401/注销清空。它们不是生产地理数据或 VPS 受限验收。正式 root 更新、实际 unit 试跑、站主三类页面确认及自然 hourly 新 generation 的结果以新 OpenSpec 实施记录为准；未完成时不得宣称上线。

地理更新的独立 root 操作、信任边界、磁盘并存预算和回滚见 [地理诊断 root 交付](TRAFFIC_GEO_ROOT_OPERATOR.md)。旧 e112 配置验收入口不可用于新 geo 配置；不要改旧 plan/state 消除漂移。

地理功能最终上线状态（2026-11-09）：后台/API release `20261109-traffic-geo-api-041444`、离线6a276双库与受限producer已启用；站主三类页面确认正常，15:00:30首轮自然hourly成功，15:00:32新报表869请求、generation `10d98518f80c48f9b9aab85a8022bf1a`，API/磁盘同代、固定数据版本及源hash匹配。Timer active/enabled，下一轮16:00:05。真实受限人工试跑合计峰值62,849,024B/128MiB cap、CPU25%，原20秒分析阶段不变。OpenSpec12/12已验收；上述旧“尚未root/尚未geo”文本为历史过程，不是当前状态。实际完整证据见新变更 implementation-evidence.md 与 [root运维资源](TRAFFIC_GEO_ROOT_OPERATOR.md)。
