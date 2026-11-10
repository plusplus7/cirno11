# Implementation evidence

## Scope and current gate

实现只涉及本变更的私有访问诊断；工作区既有的地图/车厢改动未作为本变更交付。生产未安装 GoAccess、未改 nginx/logrotate、未部署此后台/API、未启用定时任务。

初次实现的生产阻塞是 CentOS8/systemd239/cgroupv1无法证明严格禁swap。站主随后明确采纳RAM+swap合计128MiB兼容策略，现已同步规格与守卫，且只读平台probe可用；历史strict模式在v1仍拒绝。不以无界cron、全机swapoff或迁移宿主cgroup绕过。上线仍需用户root应用配置、验证真实unit限额与日志试跑；阶段4不因平台capable就勾选完成。

## Contract, API and UI

- 先写快照/私有读取测试，缺少模块时失败；加入接口骨架后 17 项中 6 项因行为缺失失败，再实现校验与读取，全部通过。
- API 测试在注册接口前出现缺少 no-store、已登录 404 的明确失败，再实现接口；验证匿名/过期拒绝、固定目录、重复只读访问、损坏文件脱敏和现有安全头。
- 展示测试在空组件时 6 项失败，完成后通过；浏览器实测发现窄屏网格 min-content 撑宽，修正为 `minmax(0, 1fr)` 后确认页面无水平溢出。
- 独立代码审查发现损坏快照语义约束和跨代状态配对缺口，新增 7 个语义拒绝与 3 个状态关联案例后修正；失败日志与修复均已实际运行。补充按当前时钟判断陈旧的回归案例，先失败再修正。
- 私有文件使用固定路径、普通文件/O_NOFOLLOW 检查、有界读盘和字段白名单，检查配置目录不位于实际公开根目录（包括符号链接别名）内。损坏状态不隐藏于成功数据；异代状态有界重读，旧状态不附到新报表，较新失败可保留旧快照。
- UI 只在选中标签后 GET；刷新不启动分析；每分钟只本地重新计算陈旧状态。浏览器验证跨两小时不产生额外请求、延迟响应期间注销不恢复私有数据、401 回到登录。

验证命令及已观察结果：

```text
npx vitest run tests/trafficDiagnostics.test.ts tests/trafficDiagnosticsApi.test.ts tests/trafficDiagnosticsView.test.ts
38 tests passed

npm run check
exit 0

npm test
34 files / 356 tests passed

npx rsbuild build
exit 0

node --import tsx scripts/qa-traffic-diagnostics.ts
public isolation, private lazy reads, refresh/loading/retry, states,
IP ordering, escaped text, mobile overflow and session cleanup passed

openspec validate add-private-goaccess-diagnostics --strict
valid

git diff --check
exit 0
```

构建后检查初始两个 JS 文件不含诊断 UI 标识，dist 不含 snapshot.json/status.json。此处是前端编译与隔离验证，未将其表述为完整内容再生成、生产发布或公网验收。测试输出含 Node 27 / tsx 的 DEP0205 提示，不影响退出状态。

浏览器截图：`output/traffic-diagnostics/desktop.png`、`mobile.png`，已查看。UI 数据为显式合成 fixture，不代表真实访客；实际 owner session 和文件读取另由真实 HTTP API 测试覆盖。

浏览器流程只启动前端开发服务，主页的本地 `/media/photos/thumbnails/` 请求因后端4000未启动而记录 ECONNREFUSED；没有将该流程声称为主页媒体验收。诊断页面、bundle隔离及上述交互断言通过，完整媒体/公开站点回归仍属于未完成的生产阶段。退出时已停止本次前端开发服务。

## SRE evidence

实现与命令见 [运维资源](../../../../resources/TRAFFIC_DIAGNOSTICS.md)。SRE 使用真实 GoAccess 1.12 验证 JSON 映射；真实 nginx/logrotate/ACL 的隔离 Linux 测试验证主站日志边界、查询移除、IPv4/IPv6、伪造 XFF、原始 SPA 路径和轮转后 admin 读取。

独立审查还发现稳定存在的未压缩/压缩同名轮转副本可能重复计数，以及生产者语义校验不足可能先覆盖好快照、随后被 API 拒绝；这些由 SRE 先补失败测试再修正。普通 Python 测试默认跳过真实二进制/特权 Linux 场景，不能把 skip 当成通过该集成验收。

运行限额演练的原始工具输出与出处保存在 `output/deploy/20261108-traffic-runtime/`。旧 unit 下 OOM/timeout 故障演练证明整组终止、锁释放、旧快照保留和安全状态更新；后续审查发现 systemd 每阶段重置超时，旧 `115+5` 不能证明整次事务 120 秒，必须以修正后的预算及验收为准，不能沿用旧证据宣称新 unit 已完成验收。

初次实现代码复审：所有已报告的 Critical / Important 均已关闭。新 unit 已改为逐阶段累计90秒的保守预算，12项runtime测试含10项通过及2项专用VM集成跳过；新unit在非特权native Linux systemd257语法检查通过。由于没有专用VM新运行验收，2.5仍未完成；4.1–4.5同样保留未完成与明确阻塞说明。该阶段进度15/21；后续root交付见下节。

主agent独立复核 `GOACCESS_TEST_BINARY=/tmp/cirno11-goaccess-build/goaccess-1.12/goaccess python3 scripts/ops/test_traffic_diagnostics.py`：28/28通过，无跳过；普通nginx测试7项含1项真实Linux跳过，普通runtime测试12项含2项VM跳过。AGENTS、QA与访问诊断资源的本地Markdown链接均检查通过。

隔离 systemd 测试之后，本地 Docker 的 amd64 容器出现 exec-format-error，native 容器可用。没有测试前的 binfmt 注册快照，严格因果未确认；已停止特权测试，未重启 Docker 或猜测修改全局注册。相关临时容器清理与证据见运维资源；此环境问题不影响已检查的生产 VPS，但保留为未解决项。

## Root operator handoff

用户要求准备脚本并由其自行执行root后，新增任务4.6/4.7。新增 `traffic-operator.py`、`traffic-bundle.py`、相应测试与 [root步骤](../../../../resources/TRAFFIC_ROOT_OPERATOR.md)，沿用原资源策略，没有把root权限当作禁swap问题已解决。

独立审查发现并通过回归测试修复：默认Linux Python产生pycache破坏包校验、root输入文件owner/mode遗漏、恢复失败后的不可重试状态、日志目录symlink路径、root umask077新日志0600。操作员现有全局非阻塞锁、root控制输入与父链校验、固定日志FD和ACL mask、精确journal/可重试补偿；不改变全局nginx目录所有权，不默认start/enable。

主agent独立运行operator25/25、bundle9/9；最终独立审查无Critical/Important。新版nginx/helper非特权Linux集成7/7实际输出见 `output/deploy/traffic-operator-bundle/nginx-fd-integration.txt`，不沿用旧glob/setfacl配置的证据。实际归档临时文件系统联调完成，系统命令为受控runner，不冒充真实root执行。

归档 `traffic-root-20261108.tar.gz`，826711 bytes，SHA256 `1c15f6fa49cd7928a28ebbf9c4892191bcf2b8eeee338a3ebe714a59b81f9375`；manifestSHA256 `78a54590a591c3a07479b47276318d27d1267245ca01a15419869f8607b0af96`。主agent逐项比对归档与当前源码payload一致、14个成员均为平面常规文件、无符号链接/越界路径。源SHA、外层SHA、通知及构建来源均随包校验。

已仅以admin上传到 `/var/www/cirno11/staging/traffic-root-20261108-1c15f6fa49cd/`（0700），远端归档/manifest/binary SHA均匹配。静态Linux x86_64 GoAccess在目标VPS以UID1000执行，timeout5秒内返回1.12、exit0。没有安装到系统目录、root apply、nginx reload、API/release变更或定时任务启用；生产阶段仍未完成。

该历史root交付阶段进度17/23；旧strict包在v1预检拒绝。站主随后已采纳combined模式，以下最新小节取代“等待选择”状态；不要混用旧包与新plan。

## Adopted combined-memory compatibility

用户“采纳”后，先更新spec/design/tasks，再实现显式memory-swap-combined模式。v1的memory与memsw上限各134217728、use_hierarchy=1、CPU<=25%，合计峰值/OOM记账必需；只写本诊断unit。v2继续RAM128MiB+swap0。strict仍为未配置guard的默认值，不把v1合计限制误标为swap0。

TDD与主agent独立验证：runtime25项（23通过/2专用VM跳过）、operator31/31、bundle9/9、真实GoAccess28/28、普通nginx7项（6通过/1Linux集成跳过），合计100项中97通过/3明确跳过。本轮代码安全复审无Critical/Important；发现的verify旧plan误标已补失败测试并修正policy/budget及state-plan关联，rollback保留恢复旧配置的能力。

只读VPS平台probe证实cgroup1、memory-swap-combined、合计134217728、runtimePlatformCapable=true、runtimeLimitsValidated=false、executedAsUid=1000、writesPerformed=false。登录memory/CPU路径不同被只读platform_current允许；写入守卫仍要求自身unit路径正确。不修改登录cgroup、不启动服务或改全局swap。

runtime源SHA256 `867606e5ac526bb2d90481ef6401c848c5797ae3d885fb56de001795597883a3`，unit SHA256 `ab7f053c3e6faaa898da53492c30df6aa27f877b574b374b6a7bf63a231e8d79`。这些是审查通过版本，不代表已做真实内核OOM/超时验收。新包交付与实际root命令见root步骤；旧1c15f6fa49cd包仅保留历史，不再适用于本次配置。

兼容新包 `traffic-root-20261108-combined.tar.gz` 共828521 bytes，外层SHA256 `e112cc9a4035432e51ba6cc518093d82c4de8de3f0f89b767a6209e9662e9668`，manifestSHA256 `0a6127bc5778f53a0d09ad78d4b7eac10ce2fef338a6ab7efc00f7ce16e31c02`。主agent独立核对12个payload逐项SHA及当前源码一致、归档无越界/链接；实际归档临时文件系统事务联调通过，系统命令仍明确mock。

新staging `/var/www/cirno11/staging/traffic-root-20261108-e112cc9a4035/`（0700）已上传并核对归档/manifest/二进制SHA；admin UID1000在目标VPS实际执行GoAccess1.12成功，新包自己的只读平台probe为capable=true。rootPreflightExecuted=false、runtimeLimitsValidated=false；无系统安装/reload/启动。旧staging保留并新增过期指引，没有删除用户文件。证据为combined-bundle-evidence.json、combined-archive-integration.json、combined-remote-verification.json和combined-platform-preflight.json。

当前20/26任务完成。剩余2.5和4.1–4.5是root实际配置与新unit资源/恢复/公网验收，不能因新包准备及平台功能可用而勾选。用户下一步按root步骤复制/校验、preflight、审阅plan并执行其nextCommandShell；timer默认仍关闭。

## 单一 VPS bootstrap 交付（2026-11-08）

- 任务4.9已验证完成；任务总进度21/27，生产root执行及真实运行验收仍待操作员执行。
- VPS入口 `/var/www/cirno11/staging/run-traffic-setup.py`，admin所有0700，15017 bytes，SHA256 `fa7b6bcf346273c29151e4cf9900dc0b4c74ff77bdef73c31bc26eabcdd33fcd`；本地独立复核同字节。
- `python3 -m unittest scripts/ops/test_traffic_bootstrap.py`：13/13通过；独立安全审查无Critical/Important问题。实际e112归档在临时FS完成有界提取、清单、权限与复用检查，真实PTY确认读取通过。
- VPS以admin只导入入口并调用其read_file，实际来源目录遍历及归档SHA验证通过；未调用main、未执行生产root、未改配置或服务。证据见 `output/deploy/traffic-operator-bundle/bootstrap-staging-verification.json` 和 `bootstrap-extraction-verification.json`。
- 单一root命令与回滚入口记录在 `resources/TRAFFIC_ROOT_OPERATOR.md`，先验证入口独立SHA再执行；显示diff后需终端输入APPLY，timer保持禁用。现有combined包未修改。

## 操作员应用结果与继续验收（2026-11-08）

站主报告已执行单入口root配置，粘贴verify JSON：configured/configurationValidated/configurationHashesMatch/nginxValidated/rotationValidated=true，driftCount=0，reasons=[]；memory-swap-combined、134217728；service inactive、timer inactive/disabled；runtimeLimitsValidated=false、apiDeploymentSeparate=true。此处明确记录为用户提供证据，不声称agent执行root或已通过真实运行验收。

继续任务时fresh本地检查：npm run check exit0；诊断三文件38/38测试通过；runtime25项中23通过、2专用VM测试跳过。当前本地主机无qemu-system-x86_64/qemu-system-aarch64/limactl/multipass/tart可执行入口，尚未确认有可用独立Linux VM；不启动共享Docker特权测试。SRE继续只读检查实际日志/配置与发布前提，root动作仍由用户执行。

### 运行验收材料审查与故障原因修正

独立review确认当前LinuxSystemdTests仍用未指定combined策略的env、v2 swap0断言及3秒timeout override，不能据此验收目标v1 combined或实际20/5秒unit阶段总预算。需独立VM记录实际systemd/cgroup版本、unit SHA、本轮journal/InvocationID、完整耗时、后代清理及真实generator成功/失败保旧；2.5保持未完成。

发现failure_status将systemd通用resources结果误标memory。TDD新增回归先观察memory!=interrupted失败，再移除该映射；resources现在落默认interrupted，明确oom-kill仍memory、timeout仍timeout。仅修改本地generator及测试，源码SHA256 `902f62763e94093bc0196b63c521ecf0258aebeceb9b2f534851241d344d5255`；e112归档、bootstrap及生产安装未变，不能再以归档与最新generator同字节描述。主agent独立运行generator29项：26通过、3真实GoAccess依赖项跳过；定向分类回归通过。

另发现累计OOM指标的归因风险：当前report返回累计计数，main以大于零覆盖当次失败，无attempt基线；模拟timeout加既有计数会误标memory。实际cgroup是否跨轮保留需systemd239 VM验证，相关状态归因在此验收前不算完成，不启动生产分析。

### Owner waiver and revised acceptance

Owner explicitly said no OOM/timeout tests. Design/spec/tasks/resources now remove fault injection and the dedicated VM prerequisite, while preserving all resource limits and actual VPS guarded single-run acceptance. Historical missing-VM blocker no longer applies; unperformed injection tests are waived, not passed. API candidate preparation and operator single-run entry continue.

Fresh main-agent generator verification with `GOACCESS_TEST_BINARY=/tmp/cirno11-goaccess-build/goaccess-1.12/goaccess python3 scripts/ops/test_traffic_diagnostics.py`: 29/29 passed, no skips (real native GoAccess1.12). Independent minimal-fix review: no Critical/Important.

SRE actual post-root facts: `output/deploy/20261108-traffic-post-root/readonly-facts.json`. Dedicated collection probe HTTPS200 entered dedicated log once with query removed; HTTP301 only global log, media/diagnostics excluded, admin readable. No visitor IPs printed. Existing app344MiB; free about1.2GiB. Root rotation acceptance still pending. Exact frontend/API overlay `traffic-api-frontend-overlay-20261108.tar.gz`: 45101 bytes, SHA256 f8243cc67d0b2ea3b63e7d1161bcbab0eba1c3ef1bdd32170e58ae6ab4e28a97; 8 runtime and 5 validation files. Main independently confirmed archive hash, flat regular members and source byte equality. Production source baseline/candidate validation handled separately before activation.

### Actual API/frontend deployment

SRE deployed reviewed candidate via guarded maintenance transaction after owner instructed continue. Release `20261108-traffic-api-152658-dirty`, API PID27065 at 127.0.0.1:4000; original nginx diagnostic config unchanged; service inactive, timer inactive/disabled. Candidate342/342 tests, check, actual production build and verifyRelease passed; all36 post payloads,97 image refs,11 photos,27 generated assets and full17-label map preserved. Fresh public/API/hosting evidence independently inspected by main: anonymous/expired401 private,no-store, authenticated200 missing,6public routes200,3entry assets match,media200,private artifacts not public,hosting17checks errors[]. Final free900538368 bytes.

Evidence `output/deploy/20261108-traffic-post-root/`: candidate-api-verification.json, source-overlay-verification.json, content-comparison.json, public-verification.json, final-state.json, activation.log, hosting-verification.json. Activation SHA47ad06496f5ad86c92a6083310c8dbf1043edbc288b1f2b6649c6a2be5025286; rollback SHA8c4cdb96184e23c389b1c078c2f9af2d3397bcdc68a6c515ed59cdc6cf4ae52b. Complete app rollback `/var/www/cirno11/app-before-20261108-traffic-api-152658-dirty`, static rollback `20261108-map-labels-123311-dirty`. Independent scope/transaction review no Critical/Important.

Main attempted actual browser QA through CUA; browser host unavailable and native Chrome cgWindowNotFound. CUA segment completed with blocked outcome. HTTP/API checks do not count as actual authenticated browser panel acceptance. No production root commands, analyzer start or timer enablement by agents. Tasks4.3/4.4 remain partial awaiting real single run/report, browser acceptance and schedule.

### Single-run root handoff ready

Trial entry `/var/www/cirno11/staging/run-traffic-trial.py` uploaded and independently hashed:13824bytes, SHA2566168ff6f38daf31b52aea2d5eda08b5d199385621c6dc1a3b9d1b4b510219741, admin1000 mode0700. Main local SHA/size match remote evidence. Fresh15/15 tests and Python3.6 grammar passed; independent security review no Critical/Important. Entry pins5 installed hashes and root-only exact env, bounds process output, associates cursor/InvocationID/generation, validates actual metrics and120s/lock release, and keeps timer disabled. Root copy/checksum/execute command in resources/TRAFFIC_ROOT_OPERATOR.md.

SRE read-only remote module import verified5 installed anchors; root env not readable byadmin, no privilege escalation attempted. Evidence output/deploy/20261108-traffic-trial/staging-verification.json. No production root, analyzer execution, forced rotation, injection or timer activation byagents. Runtime tasks remain pending operator execution, not marked done merely because entry was uploaded.

### Operator trial timeout (2026-11-08)

Operator supplied `trialSucceeded:false,runtimeLimitsValidated:false,reason:command-timeout,timerEnableAttempted:false`. This is a trial-wrapper command timeout, not evidence of analyzer OOM or the unit execution deadline. SRE actual read-only follow-up: service inactive/default result, no attempt/status/snapshot, timer disabled/inactive. Native and original wrapper calls for timer/service properties and global cursor were fast under admin; root-specific visibility/latency remains unverified. No speculative timeout increase, no analyzer restart, no production root by agents. Prepare minimal root read-only stage-timed probe to establish the failing boundary. Runtime acceptance tasks remain incomplete.

Read-only root phase probe delivered: `/var/www/cirno11/staging/run-traffic-probe.py`,4101bytes,admin1000/0700,SHA256bcb28df0aec4b6ec7916b3a8b4dabdf854702ff2de70710c0150031ce063346f. Main source hash/size matches remote evidence `output/deploy/20261108-traffic-trial/readonly-probe-staging.json`. Fresh4/4 tests,Python3.6 grammar and independent read-only security review passed. Probe authenticates existing root6168 helper bytes and times only3 read-only commands, no start/enable/config writes. Neither root probe nor analyzer was executed byagents; actual root output is needed to locate timeout. Installed bundle/unit and original trial unchanged; no resource-limit relaxation or completion checkboxes.

### Root read-only probe result (operator report, 2026-11-09)

Operator reported three successful phases: timer-properties0.016s,service-properties0.015s,global-cursor3.0s with cursor;elapsed3.03s;inactive service/no invocation,timerdisabled;unitStartedfalse,configurationChangedfalse. This does not reproduce the original5s command timeout and is not analyzer runtime evidence. SRE fresh admin read-only follow-up still finds only the26-byte0600/admin collection marker,no lock/attempt/status/snapshot;Home/session200 and anonymous diagnostic401. Root cause remains unconfirmed. Next minimal change adds fixed command-stage/startRequested observability to an independently versioned trial, leaving deadlines, installed files and6168 helper for the probe unchanged.

### Observed trial entry delivered (2026-11-09)

Minimal TDD instrumentation adds fixed command stage/startRequested on failure; original reason,5s command deadline,130s outer wait,120s task acceptance and5 installed anchors remain unchanged. Red regression exercised8 timeout stages;17trial+4probe tests passed, including same-length authenticated-payload tamper refusal after canonical helper update. Independent review no Critical/Important. Root cause is still unconfirmed; this is diagnostic instrumentation, not a claim that the original timeout is fixed.

New unique entry `/var/www/cirno11/staging/run-traffic-trial-observed.py`,14728bytes,admin1000/0700,SHA256454143a8a92dea72449e5aa2ef18574add23ff2dcc4aef1e9ae30f497b601d8c. Remote FD read verified source bytes;main local hash and fresh21 tests match. Old6168 trial and bcb28 probe are retained unchanged; new root target is `/root/cirno11-traffic-trial-observed.py`, preserving the probe pinned helper. Evidence:output/deploy/20261108-traffic-trial/observed-trial-readonly.json and observed-trial-staging.json. No root/analyzer/timer activation byagents;runtime tasks remain incomplete pending actual run.

### Successful actual bounded run and owner acceptance (2026-11-09)

Operator reported real original-unit run success at00:23:42-43 Asia/Shanghai,4.538s;guard limits validated,source integrity verified,analysis lock released,timerdisabled. RAM+swap budget134217728bytes,peak23990272bytes(22.88MiB),CPU.25,cumulative OOM/limit0,input21729/output8016/workspace8288,disk901488640bytes. Summary111requests/12approximate visitors/623896recorded bytes/4errors. This is actual operator evidence,not injected failure testing. Original transient command-timeout cause remains unproven;successful retry is not claimed as a root-cause fix.

SRE independently verified disk/API/status/attempt generation match and complete success through read-only SSH/HTTPS;owner API200 ready and anonymous/expired401,allprivate/no-store;public six routes200;serviceinactive/success/exit0,timerdisabled;private5filesadmin0600. Evidence:output/deploy/20261108-traffic-trial/post-success-readonly.json. User separately confirmed real admin panel visible and normal;the JSON browserVerified=false only describes agent tool access before that user confirmation.

Tasks2.5/4.1/4.3 now have actual runtime/platform/deployment evidence. Task4.5 recovery evidence includes actual signed-archive temporary-filesystem plan/apply/verify/rollback with mocked system commands (combined-archive-integration.json),low-disk skip retaining old snapshot,and compensation tests. Production evidence is automatic oneshot exit,free lock,disabledtimer and healthypublic/API;no production rollback,low-disk injection,OOM/timeout injection or explicitstop-command run is claimed. Owner waived OOM/timeout injection. Known cumulative-counter/failure-classification limitations remain documented.

Fresh recovery verification: three targeted unittest cases passed (low_disk_and_workspace_preserve_old,success_apply_verify_rollback_exact_and_idempotent,late_failure_restores_config_and_root_assets); these use temporary filesystem/controlledsystemcommands and simulated lowfree bytes,not production rollback/disk filling. StrictOpenSpec validation passed before checking tasks2.5/4.1/4.3/4.5 complete. Current25/27complete;4.2 production rotation and4.4 timer/firstschedule pending.

Final operator entry uploaded `/var/www/cirno11/staging/run-traffic-finish.sh`,3517bytes,admin1000/0700,SHA3bbdac38321e04761d3a534c5149c177f6335aba0dd83a3a5276e5030a49ef65. Main independently checked source hash and bashsyntax;independent review no Critical/Important;remotehash matches finish-staging.json. Fresh archiveCount0 is the unverified rotation precondition. Script performs onlydedicated normalrotation and safety assertions,then enables hourlytimer only after all checks;no actualroot/rotation/timeractivation byagents. Root execution and returned nexttrigger/firstschedule evidence required before final task checkboxes.

### Final rotation and timer state acceptance (2026-11-09)

Operator finish execution passed all4source hashes,ACL helper twice,normal dedicated rotation and assertions. Old/archive logical bytes121761 equal,newactive164bytes,marker unchanged,timerenabled. Next2026-11-09 11:00:01Asia/Shanghai,LastTrigger empty. SRE fresh read-only proof post-finish-readonly.json confirms gzipvalid/adminreadable,archivecompressed7294bytes,newinode35021159,matching marker,timerenabled/active/waiting,serviceinactive/success0,ownerready200/anonymousexpired401no-store,6publicroutes200. Main independently inspected this evidence. No agent root/rotation/start/timer mutation.

Tasks4.2 and4.4 are now complete under the original wording: enable hourlytimer and inspect initial schedule state. No requirement was changed to drop a first-run execution test;the task did not require waiting for the first natural trigger. Evidence explicitly records scheduleStateVerified=true and firstScheduledRunExecuted=false;manualrun is not presented as timer execution. Current report00:23 is stale at10:18 as expected;first natural generation/update remains a future monitoring event. All27implementation tasks verified complete;change remains unarchived.

### First natural hourly execution confirmed (2026-11-09)

Fresh SRE read-only SSH/HTTPS evidence `output/deploy/20261108-traffic-trial/first-scheduled-run-readonly.json` independently inspected by main:timerLastTrigger11:00:30Asia/Shanghai matches service start;mainexit11:00:31,Resultsuccess/ExecMainStatus0;invocation5189c792333d4c99b90350b59306f5bd matches attempt and trusted first-window journal,attempt/status/snapshot generation7596aafb424146709623907f45cbaf40 matches. Statussuccess/null,generated11:00:31. Actual journal guard supports combined128MiB,CPU.25,aggregate peak24891392bytes. Newsummary472requests/109approxvisitors/4234015recordedbytes/9errors. OwnerAPIready/stalefalse,samegeneration/summary,anonymous401no-store,Home/session200. Timerenabled/active/waiting,next12:00:29. No root/start/enable/plan change/injection byagents. This proves natural timer execution separately from00:23manualrun and earlierwaiting-state acceptance.
