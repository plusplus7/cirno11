# 地理诊断独立 root 更新交付

对应 OpenSpec `add-traffic-geolocation` 4.1。agent 只准备本地文件、验证和 staging 交付；生产 root 更新、试跑与后续调度由站主执行。旧 e112 安装包、bootstrap、operator、trial 和它们的 plan/state 不修改、不覆盖、不混用。

## 信任和范围

新工具为 `scripts/ops/traffic-geo-operator.py` 与 `traffic-geo-bundle.py`；实际冻结单入口源码和测试保存于 `scripts/ops/traffic-geo-entry.py` / `test_traffic_geo_entry.py`，与交付 staging 入口逐字节一致。归档、manifest 和单入口分别给出独立 SHA256；这是哈希认证清单，不是密码学签名。不得把同一 admin 可写目录里的 checksum 当作独立信任来源，也不能直接 root 执行 staging 源码。单入口必须先有界复制到 root 私有临时文件，验证交付 SHA，再原子放入 `/root` 并以 `python3 -I` 执行。

包包含新版 generator、其两个必需 sibling `traffic-geolocation.py` / `traffic_geo_contract.py`、静态 Linux x86_64 lookup helper、成对 IPv4/IPv6 库和 dataset manifest、完整 reader LICENSE 与 musl/Zig notices、hardening patch、native 构建说明/记录及新操作员源码。逐文件 SHA/长度、数据 provenance 和 helper pin 交叉验证；不能用另一个 ELF 配一个自造 build record 冒充已批准 helper。

安装范围仅为：

- `/usr/local/libexec/cirno11/traffic-diagnostics.py`、`traffic-geolocation.py`、`traffic_geo_contract.py` 与 `traffic-geo-lookup`。
- `/etc/cirno11/traffic-diagnostics.env`，在原 combined 环境的末尾增加 `TRAFFIC_GEO_ROOT=/usr/local/share/cirno11/traffic-geo` 和 `TRAFFIC_GEO_HELPER=/usr/local/libexec/cirno11/traffic-geo-lookup`。
- `/usr/local/share/cirno11/traffic-geo/versions/<dataset-id>/` 及原子 `current` 指针。目录0750 root:admin、文件0640；helper0750 root:admin，Python producer0640 root:admin。

runtime、service/timer、GoAccess、nginx/logrotate、旧 ACL helper 不更新。API/release、内容/媒体、日志、采集 marker 与既有快照不被 root 更新器写入。新 generator 的已审阅差异包含 geography 功能和此前尚未上线的 `resources → interrupted` 分类修正；不声称修复累计 OOM 跨轮归因或旧 trial 的偶发命令超时。

## 旧信任状态的继承

新 bundle 基线锁定实际旧 generator、runtime、unit/timer、GoAccess、旧 operator 的 SHA/长度；root env 的预期值来自此前操作员成功的精确 env 验证，admin 无权 fresh 读取。新 root preflight 必须读取真实文件并拒绝任何差异，不能把预期 env 值标成 fresh admin 证据。

新事务记录实际旧 e112 私有 plan/state 的哈希（若存在）并持续检查，不重写它们。geo 更新后的 generator/env 与旧 e112 记录不同是**明确的替代关系**：新 `verify`/`trial` 成为本次变更的验收入口；旧 e112 verify/trial 应拒绝漂移。不要修改旧 state 来消除报错，也不要用旧 apply/rollback 覆盖新配置。新 geo rollback 恢复旧 generator/env 的原始字节、owner/group/mode/ACL 后，旧信任记录才重新适用。新版 API/UI 的回滚仍走独立 app 发布事务。

## 复制、解包及磁盘峰值

固定的单入口与其 SHA、归档 SHA、manifest SHA、大小和 root 工作目录保存在最终交付 `output/traffic-geolocation/root-update/delivery.json`；staging 上传完成前不声称这些文件已在 VPS 可用。具体入口与 root 命令见本页末尾的最终交付记录。

`unpack` 在内存中认证有界归档并严格验证 flat allowlist、duplicates、regular files、link/type、owner/mode、长度和全部内容哈希。认证前不执行归档中的代码。它在 root 复制/解包**之前**计算：已有 free 减 root 归档副本、解包副本、未来版本安装、目标文件、原配置备份及临时/journal 余量，投影至少保留512MiB才落盘。安全 staging 上传前也须用实际 free 扣除上传包并保留这一完整并存余量。

随后 `preflight`/`plan`/`apply` 再检查真实 free；这时归档和解包已占盘，不能再假称它们是未落盘的开销。`diskBudget` 明确列出已存在包/版本、未来新增版本、安装目标、备份与额外峰值。旧版本和 root 交付副本均在实际 free 中计账。全局 installed `versions/` 最多两个，第三个版本拒绝；不会删除旧交付、回滚目录或无关内容以腾空间。目录/文件的 owner、权限或指针异常一律拒绝，不盲改既有 metadata。

## 更新顺序

1. 站主先把已独立校验的单入口复制到 `/root`，以 `python3 -I` 执行。入口只从固定 staging 读取与其固定 SHA 一致的归档/操作员字节，后续执行 root 私有认证副本。
2. 验证解包与 preflight，生成全新私有 review。plan SHA 绑定新 manifest、dataset、实际旧 source/hash/metadata、env、版本指针、旧控制状态与明确 combined128MiB 策略；既有 plan 不覆盖。
3. 审阅实际 generator/env 差异、安装目标、dataset 版本与磁盘预算，再以实际 plan SHA 明确 apply。单入口要求真实 `/dev/tty` 中输入 `APPLY`，取消只保留计划。
4. apply 先核实 systemd manager 的 FragmentPath、DropInPaths 和 daemon-reload 状态，再 disable/stop timer，stop service 并确认 inactive/disabled；不能靠一条命令 exit0 当作已停止。源配置仍未漂移才安装。所有新内容先写私有临时文件并 fsync，最后原子替换 current。
5. 新 `verify` 检查实际 installed hashes/metadata、数据目录/文件组权限、版本指针、旧控制状态和停止状态。该结果仍是 `runtimeLimitsValidated:false`，不替代实际受限执行。

未增加 systemd phase，不改128MiB RAM+swap、25% CPU、120秒总预算、20秒分析阶段、32MiB input/workspace、5MiB snapshot 或512MiB门槛。不迁移 cgroup、不关闭全机 swap、不安装软件或编译工具链。

## 单次试跑与回滚

同一个新单入口的 `--trial` 仅在 update/verify 成功、已安装源码/数据与新 receipt 一致且 timer 关闭时，启动原始 `traffic-diagnostics.service` 一次。它通过 fresh journal cursor、InvocationID、attempt/status/snapshot generation、完整地理契约和 dataset 两库 SHA 绑定本次结果；检查限额/合计峰值、时间、输入、输出、工作区、磁盘和锁释放。只打印安全汇总；不输出访客 IP、原始日志、查询凭据或 journal cursor。累计 OOM 计数标注为累计，不据此归因为本轮。

单入口 `--rollback` 不受平台 capability 或512MiB预检 gate 阻断；它验证 root bundle/plan/state/backup catalog、当前文件/metadata/指针无漂移后停 timer/服务，恢复本事务实际旧配置。ACL恢复只使用已记录的 root 文件 FD。补偿失败保留 `recovery-required`，允许同一可信入口重试；不能把部分恢复写成成功。不可逆的日志/marker/snapshot 清理完全不在本工具中。已解包的版本数据保留以供审查，不自动删除。

新入口没有 enable 操作；update、trial、rollback 均保持 timer 关闭。必须等真实受限生成、API/页面验收和站主确认三类地理展示正常后，才进入另行审阅的恢复 hourly 步骤。既有 OOM/超时故障注入豁免保留，不把豁免当作通过。4.2/4.3 在实际 root 执行和页面确认前仍未完成。

## 本地验证与最终交付

新 operator/bundle 走 TDD，先验证缺实现和各安全边界失败，再实现转绿。覆盖包/plan/provenance/权限漂移、磁盘预复制门槛、单版本指针、最多两版本、旧控制状态/日志/marker/快照保留、停止状态、失败补偿及重试、精确回滚和新代受限 trial。临时文件系统与受控 systemd/journal runner 不冒充 Linux 内核或生产 root 验收；独立审查结果和最终包实际 SHA 另行记录。

## 实际版本交付记录（2026-11-09）

本地实际包和入口已生成，以下 staging 路径为交付目标；上传/远端核验由 SRE 另行记录，不能据此认定生产 root 已执行。

- staging：`/var/www/cirno11/staging/traffic-geo-root-79eb3c60c148`。
- 归档 `traffic-geo-root.tar.gz`：11,602,379 bytes，SHA256 `79eb3c60c14810034b819cee5e902a8defee7eab48d473865f1f535cea0a8c3f`。
- manifest SHA256：`f5e969cbe96cce7241b158bcbed7ffe05208fd2d3be1aa0c6ec003830e6f9fa6`。
- 独立操作员 SHA256：`0875004189c668dfd63d7771c7400b2b2a4f4e1d325703a75e6b39e2f32cdeff`。
- 单入口 `run-traffic-geo-update.py`：9,660 bytes，SHA256 `fd63af3f68b26eeca5f8e472579b7a92e3f7006c212dcc0c6d70493a8a1b9bcd`。
- dataset manifest SHA256：`4afacbd2542279b67a506851e57a280b854599f712abbdbeeb24788e29b71cfc`，双库48,400,527 bytes。
- Linux helper：35,576 bytes，SHA256 `d015c8ba2bdcb8ae72a19959c4e850d98e308c16f7a164ed295bdad12d533982`。
- 完整 LICENSE/notices：21,120 bytes，SHA256 `5ef28319072111363faf7c8fa1f4c05c12f3a5e2778ad5bb80144f5c4fccb7bf`。
- root 工作目录：`/root/cirno11-traffic-geo-f5e969cbe96c`；与旧 e112 工作目录完全独立。

上传前的保守实际 free 门槛为661,435,622 bytes（512MiB + 两份归档 + 两份全部展开内容 + 4MiB余量）；解包入口仍将按现场真正旧文件/版本/副本重新计算，不能用这张表代替现场检查。

SRE 确认上传后的独立 root 更新命令：

```sh
traffic_tmp=$(mktemp /root/traffic-geo-entry.XXXXXX) && timeout 10s head -c 9661 /var/www/cirno11/staging/traffic-geo-root-79eb3c60c148/run-traffic-geo-update.py >"$traffic_tmp" && printf '%s  %s\n' fd63af3f68b26eeca5f8e472579b7a92e3f7006c212dcc0c6d70493a8a1b9bcd "$traffic_tmp" | sha256sum -c - && mv -fT "$traffic_tmp" /root/cirno11-traffic-geo-f5e969cbe96c.py && python3 -I /root/cirno11-traffic-geo-f5e969cbe96c.py
```

审阅真实差异后输入 `APPLY`。成功配置验收之后，使用同一个已校验 root 私有入口试跑一次：

```sh
python3 -I /root/cirno11-traffic-geo-f5e969cbe96c.py --trial
```

配置只读验收和回滚分别为：

```sh
python3 -I /root/cirno11-traffic-geo-f5e969cbe96c.py --verify
python3 -I /root/cirno11-traffic-geo-f5e969cbe96c.py --rollback
```

34项新 root operator/bundle 测试、6项单入口测试及 Python3.6 语法验证通过。实际归档已完成安全解包、认证、plan → apply → verify → rollback 临时文件系统联调：旧 generator/env/控制文件、采集 marker 和快照字节保留/恢复，真实48,400,527-byte双库原子指针可逆。systemd/ACL命令使用受控 runner，不代表实际 Linux 内核限额验收。核心、单入口与真实归档完整认证链的独立安全审查均已通过，无剩余 Critical/Important。所有证据在 `output/traffic-geolocation/root-update/`；agent 未执行生产 root、未停线上 timer、未安装数据或修改生产快照。

实际交付状态（2026-11-09）：三文件已上传上述固定staging并逐SHA/长度/owner/mode核对；目录admin0700、入口/operator0700、归档0600，均常规文件/nlink1。上传前free848,846,848B，上传后837,185,536B。entry只做admin只读来源probe，未执行main、解包、root更新或trial。实际应用/API release已为 `20261109-traffic-geo-api-041444`，旧base报表可读、geo尚未生成；旧timer仍active/enabled，待站主运行新更新器才停用。不要把应用发布、文件上传或本地Linux实验当作新producer已安装。交付及生产证据见对应OpenSpec实施记录。

## 新版试跑 command-timeout 的只读定位

站主安装返回configured:true，但单次trial返回command-timeout。静态安装验证不代表限额试跑成功。当前只读检查是新版程序/双库已安装、timer inactive/disabled，快照仍是旧13:00:31一代且无geo、无新attempt；不能仅凭空InvocationID/manager时间断言从未启动，也不能把通用命令超时归因分析器。admin同wrapper三条只读命令均5秒内成功，不代表root可见全部journal也同速。

新的只读探针源码为 `scripts/ops/traffic-geo-trial-probe.py`，测试 `test_traffic_geo_probe.py`，9项及独立安全复核通过。它只认证既有rootcache0875和f5e manifest、只读校验、查询timer/service、读取marker及测量global/unit cursor；不启动/停止/启用任务，不改配置/缓存/receipt，不输出访客IP或原始游标。全局24秒信号预算、每命令最多5秒。旧6168 probe不能用于新geo锚点。

VPS新入口已上传 `/var/www/cirno11/staging/traffic-geo-probe-1595f0051ed7/run-traffic-geo-probe.py`，6681B，SHA256 `1595f0051ed7e61b8c067c6a8057ea93496db3f6989c655b68b2268f0363711c`，admin0700/目录0700，已实读SHA与目标Python3.6静态compile核验；未运行main/root。root按以下命令私有复制、独立校验后运行，将phase JSON用于下一步定位，先不重复trial或enable：

```bash
traffic_tmp=$(mktemp /root/traffic-geo-probe.XXXXXX) &&
timeout 10s head -c 6682 /var/www/cirno11/staging/traffic-geo-probe-1595f0051ed7/run-traffic-geo-probe.py >"$traffic_tmp" &&
printf '%s  %s\n' 1595f0051ed7e61b8c067c6a8057ea93496db3f6989c655b68b2268f0363711c "$traffic_tmp" | sha256sum -c - &&
mv -fT "$traffic_tmp" /root/cirno11-traffic-geo-probe-1595f0051ed7.py &&
python3 -I /root/cirno11-traffic-geo-probe-1595f0051ed7.py
```

## 原样限额的带阶段单次试跑

站主的1595只读probe全部成功：四个show约0.015s，global/unit cursor4.0523/4.3704s、均在原5s内。不能据此宣称初次超时原因已查明或修复。新入口 `scripts/ops/traffic-geo-trial-observed.py` 仅为原0875 trial注入阶段记录runner，原命令/查询/timeout/pass_fds/清理原样透传，最多请求原unit一次，不安装、不自动重试/enable。START请求前就记录标志；CtrlC/deadline不会清掉已有标志，首失败与cleanup失败分别报告；实际started/代号/metrics只来自原成功验收结果。原128MiB/CPU25%/20秒分析/120秒unit限额保持，180秒仅是外层观察控制器预算。

新实际受限试跑入口已上传：`/var/www/cirno11/staging/traffic-geo-observed-2188fbe98572/run-traffic-geo-trial-observed.py`，9323B，SHA256 `2188fbe98572b7475a710d59bb76119d7a2f048c3e4a07471114aa9ae3a9158f`，admin0700/目录0700，常规文件/nlink1，FD实读哈希/目标Python3.6静态compile核验。12项测试通过，同源码独立审查无Critical/Important；agent没有运行main/root/trial。原包和只读probe不改。站主root执行：

```bash
traffic_tmp=$(mktemp /root/traffic-geo-observed.XXXXXX) &&
timeout 10s head -c 9324 /var/www/cirno11/staging/traffic-geo-observed-2188fbe98572/run-traffic-geo-trial-observed.py >"$traffic_tmp" &&
printf '%s  %s\n' 2188fbe98572b7475a710d59bb76119d7a2f048c3e4a07471114aa9ae3a9158f "$traffic_tmp" | sha256sum -c - &&
mv -fT "$traffic_tmp" /root/cirno11-traffic-geo-observed-2188fbe98572.py &&
python3 -I /root/cirno11-traffic-geo-observed-2188fbe98572.py
```

以输出的startRequested、startCommandReturned、failedStage/reason和phases判断具体边界；请求返回不等于unit真正启动，实际启动认证只在原trial成功时为true。定时器保持关闭，成功后仍需真实页面与hourly验收。

最新状态（实际受限试跑与页面已通过）：站主运行2188后，原unit成功生成 `dc37de2d01ed4def9e540eda8f95dff4`，合计峰值62,849,024B/上限134,217,728B，CPU25%，原controller观测10.894s（含journal查询，不等于纯分析时长），无预算放宽。SRE只读核实14:18:56报表/API同代、geo ready、630请求=已知499+未知131，三类地理面板匹配磁盘；站主确认三处显示正常。timer仍inactive/disabled。剩余仅独立finish入口恢复原hourly及自然新generation验收；初次通用命令超时未复现，不能宣称已修复根因。

## 已验收地理报表后恢复原 hourly

站主已确认三处页面正常，原root受限试跑成功且SRE只读API/磁盘同代核对通过。新收尾源码 `scripts/ops/traffic-geo-finish.py` 绑定dc37代、c595 invocation、6a276数据及原f5e rootreceipt，验证完整私有snapshot/status、双库SHA/字节/构建日期和所有installed/baseline/manager身份，再仅执行原timer的enable。它没有直接start/stop SERVICE、轮转、配置安装或额外试跑；启用失败只在身份/源仍正确时补偿disable同timer，否则报告recovery-required。页面已确认，不重复要求APPLY。

systemd239 timer在running等服务退出时Next可暂空；以同次timer.show的SubState=running、active/enabled、LastTrigger判定pending，覆盖自然整点竞争及服务ExecStopPost deactivating，不误当失败关闭。参考固定[v239 timer.c](https://github.com/systemd/systemd/blob/v239/src/core/timer.c)及[service.c](https://github.com/systemd/systemd/blob/v239/src/core/service.c)。waiting却无Next仍拒绝。一次enable不等于首轮自然更新已验证。

最终新入口已上传 `/var/www/cirno11/staging/traffic-geo-finish-c585b8629977/run-traffic-geo-finish.py`，11582B，SHA `c585b8629977ef3118d5389ac58c7493ddbc4c01425f7af94655f7c767321581`，admin0700/目录0700，常规文件/nlink1及目标Python3.6静态compile核验；16测试/独立审查通过。agent未运行root/main或timer动作。root执行：

```bash
traffic_tmp=$(mktemp /root/traffic-geo-finish.XXXXXX) &&
timeout 10s head -c 11583 /var/www/cirno11/staging/traffic-geo-finish-c585b8629977/run-traffic-geo-finish.py >"$traffic_tmp" &&
printf '%s  %s\n' c585b8629977ef3118d5389ac58c7493ddbc4c01425f7af94655f7c767321581 "$traffic_tmp" | sha256sum -c - &&
mv -fT "$traffic_tmp" /root/cirno11-traffic-geo-finish-c585b8629977.py &&
python3 -I /root/cirno11-traffic-geo-finish-c585b8629977.py
```

执行结果应为timerEnabled/timerEnabledVerified:true、analysisStartRequested:false，并有nextElapse或已自然触发的nextSchedulePending；读取返回值和实际manager状态，不能只凭命令exit0断言成功。随后须只读核对自然LastTrigger、新attempt/status/snapshot generation与固定dataset，再完成OpenSpec4.3。

## 已完成首轮自然 hourly 验收

2026-11-09首轮自然触发15:00:30、服务15:00:35成功退出（success/0），新generation `10d98518f80c48f9b9aab85a8022bf1a`、invocation `3c32fd57b39d443f8e523d563852d3a7` 与attempt/status/snapshot/API及manager关联一致。869请求=已知736+未知133，90IP/36全站地区/200路径的三类面板完整契约通过，固定6a276数据和所有source/runtime/unit/helper/数据库SHA均未漂移。匿名/过期401、owner200 no-store/nonstale、完整磁盘/API一致，公开页面、内容及地图不变。timer active/waiting/enabled，下一轮16:00:05。实际证据 `output/traffic-geolocation/trial-diagnosis/first-hourly-success.json`，OpenSpec12/12验收完成。

这是站主root启用后的自然触发；agent仅只读核对，未手动启动任务。初次通用command-timeout未复现，不能宣称根因修复。历史的“等待root/首轮”段落是过程记录，当前状态以本段为准。旧e112与原f5e/0875锚点及各诊断脚本仍分别保留，不改旧trust记录。
