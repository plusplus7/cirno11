# 访问诊断 root 操作员交付

**当前交付采用站主已采纳的128MiB RAM+swap合计兼容策略。请使用下方e112cc9a4035新包；1c15f6fa49cd旧strict包已过期，不要混用旧SHA、旧plan与新脚本。**

对应 [访问诊断运维资源](TRAFFIC_DIAGNOSTICS.md) 和 OpenSpec `add-private-goaccess-diagnostics`。本页只说明离线包及 root 配置事务；后台/API发布和最终启用仍须按原变更验收。

## 当前权限与运行边界

站主明确表示可以自行执行 root，agent 负责准备和校验脚本。agent 不代为执行 root、不改生产配置或服务。安全 staging 的上传和 admin 身份二进制检查只用于交付准备，不等同于安装或启用。

站主已明确采纳 `memory-swap-combined`：CentOS8/cgroupv1使用整组RAM+swap合计128MiB，前提是memsw控制、层级记账与CPU限额可验证。guard未配置时保留strict-no-swap默认值，strict模式在v1依然拒绝；root新包通过env/plan显式指定combined。不临时改guard、加force、全机swapoff、迁移cgroup或重启系统。

## 单一入口（推荐）

VPS入口已上传到 `/var/www/cirno11/staging/run-traffic-setup.py`，15017 bytes，SHA256为 `fa7b6bcf346273c29151e4cf9900dc0b4c74ff77bdef73c31bc26eabcdd33fcd`。以root执行以下一条命令：先有界复制到新建的root私有文件，验证独立SHA，再原子替换root入口并执行。

```sh
traffic_tmp=$(mktemp /root/traffic-setup.XXXXXX) && timeout 10s head -c 15018 /var/www/cirno11/staging/run-traffic-setup.py >"$traffic_tmp" && printf 'fa7b6bcf346273c29151e4cf9900dc0b4c74ff77bdef73c31bc26eabcdd33fcd  %s\n' "$traffic_tmp" | sha256sum -c - && mv -fT "$traffic_tmp" /root/cirno11-traffic-bootstrap.py && python3 -I /root/cirno11-traffic-bootstrap.py
```

入口固定使用本页e112归档及manifest SHA，自动进行可信复制/严格解包、预检、生成计划、展示实际差异。阅读差异后在终端输入 `APPLY` 才应用并验收；取消不会应用配置。root工作目录固定为 `/root/cirno11-traffic-bootstrap-e112cc9a4035`，重复运行会核对已有计划和配置，不重复应用。入口不会启动分析任务、启用timer或发布后台/API。

需要回滚本入口创建的计划时执行 `python3 -I /root/cirno11-traffic-bootstrap.py --rollback`。不要混用下方手动流程的另一个计划目录。

入口13项测试及独立安全审查通过；已用实际归档验证提取、权限、清单与真实终端确认。VPS仅以admin只读验证了入口自己的来源读取和归档SHA，未执行生产root。以下为高级手动流程，使用单一入口时无需逐项执行。

## 单次受限试跑（后台发布后）

后台/API已发布。当前单次入口为 `/var/www/cirno11/staging/run-traffic-trial-observed.py`，14728 bytes，SHA256 `454143a8a92dea72449e5aa2ef18574add23ff2dcc4aef1e9ae30f497b601d8c`。新版补充固定失败阶段 `stage` 和启动请求标记 `startRequested`，不改原预算或已安装单元。root执行：

```sh
traffic_tmp=$(mktemp /root/traffic-trial.XXXXXX) && timeout 10s head -c 14729 /var/www/cirno11/staging/run-traffic-trial-observed.py >"$traffic_tmp" && printf '454143a8a92dea72449e5aa2ef18574add23ff2dcc4aef1e9ae30f497b601d8c  %s\n' "$traffic_tmp" | sha256sum -c - && mv -fT "$traffic_tmp" /root/cirno11-traffic-trial-observed.py && python3 -I /root/cirno11-traffic-trial-observed.py
```

入口核对已安装e112包的5个固定源码/单元/二进制SHA和root可信env，确认timer关闭后只启动原始unit一次。以本轮journal cursor/InvocationID及attempt/status/snapshot generation核对真实限额、整组峰值、120秒预算、输入输出和锁释放；只打印安全汇总。17项trial及4项probe测试、Python3.6语法及独立安全审查通过，上传后字节已核验；agent未执行生产root或启动分析。

旧6168入口保留在原staging及 `/root/cirno11-traffic-trial.py`，供下方只读probe固定认证，不用新版覆盖它。`startRequested:true` 只表示尝试提交启动命令，不表示unit已成功运行。此次root只读probe三项均成功（状态查询约0.02秒、游标3秒），仍不能确定原超时原因；新版用于下一次正常受限试跑时精确定位，不把诊断增强写成根因修复。

站主已豁免OOM/超时故障注入；此入口不做故障注入、安装修改、强制轮转或timer启用。成功后刷新后台“访问诊断”，再确认实际报表和剩余上线验收。资源验收以本次trial结果为准，bootstrap的配置verify不能替代实际运行证据。

当前已安装generator保持e112已签版本，本地通用resources失败分类修正未随本次入口安装；累计OOM计数不能直接归因为本轮，入口明确标注这些故障分类局限。正常轮转后可读及真实浏览器面板查看仍待验收。

## 轮转验收与启用每小时更新

2026-11-09操作员已执行本节入口并通过；SRE独立只读复核正常轮转及enabled/active/waiting状态。归档逻辑121761 bytes与原active相等，新active可读且marker不变。随后已观察到北京时间11:00:30首次自然触发并成功，11:00:31新快照、退出0、实际guard及API/磁盘generation一致；下一轮12:00:29。以下保留已审阅交付命令，证据见 `output/deploy/20261108-traffic-trial/post-finish-readonly.json` 和 `first-scheduled-run-readonly.json`，不需为验证再人工触发。

已完成真实受限试跑，站主确认后台报表显示正常。收尾入口 `/var/www/cirno11/staging/run-traffic-finish.sh`，3517 bytes，SHA256 `3bbdac38321e04761d3a534c5149c177f6335aba0dd83a3a5276e5030a49ef65`。root执行：

```sh
traffic_tmp=$(mktemp /root/traffic-finish.XXXXXX) && timeout 10s head -c 3518 /var/www/cirno11/staging/run-traffic-finish.sh >"$traffic_tmp" && printf '3bbdac38321e04761d3a534c5149c177f6335aba0dd83a3a5276e5030a49ef65  %s\n' "$traffic_tmp" | sha256sum -c - && mv -fT "$traffic_tmp" /root/cirno11-traffic-finish.sh && bash /root/cirno11-traffic-finish.sh
```

脚本固定核对专用规则、全局nginx轮转、nginx配置及ACL helper的四个SHA，确认timer disabled/inactive及服务inactive。先debug全局配置，拒绝今日归档冲突，仅正常轮转专用日志一次。验证新active inode、请求写入、admin读取active和完整gzip、归档逻辑字节不少于轮转前active、采集marker不变后，才启用hourly timer并显示下一次触发时间。日志正文不输出，保留当前全部原日志，不全局force、不做故障注入或另起分析。

`bash -n`和独立审查通过，入口远端SHA/大小/0700已核对；agent未代操作员执行。任一步失败会中止，输出固定stage、timer是否尝试启用以及root私有debug路径。本次已取得真实执行及首轮waiting状态证据后完成验收，没有把“脚本准备好”当作完成，也没有把手动试跑当作定时执行。日内归档存在时会停止，禁止删除或覆盖归档来强行重跑。

## `command-timeout` 的只读定位

首次trial返回通用命令超时，尚不能据此认定分析超时。SRE只读检查未发现attempt/status/snapshot，timer保持停用；admin环境的原生命令及同一wrapper均未复现。root环境需要执行下列只读probe定位具体阶段，不重复启动分析：

```sh
traffic_tmp=$(mktemp /root/traffic-probe.XXXXXX) && timeout 10s head -c 4102 /var/www/cirno11/staging/run-traffic-probe.py >"$traffic_tmp" && printf 'bcb28df0aec4b6ec7916b3a8b4dabdf854702ff2de70710c0150031ce063346f  %s\n' "$traffic_tmp" | sha256sum -c - && mv -fT "$traffic_tmp" /root/cirno11-traffic-probe.py && python3 -I /root/cirno11-traffic-probe.py
```

入口4101 bytes，先验证root已存trial helper的固定6168 SHA及FD信任边界，只调用其run执行三条只读命令。每阶段最多5秒，输出阶段名/耗时/安全状态/hasCursor，不输出原始日志、游标、IP或路径；无start、enable或配置修改。4项测试及独立审查通过，上传后SHA/大小/0700模式核对一致。此probe不表示原因已定位或运行验收通过，须根据实际root结果继续修正。

## 离线包与可信复制

交付归档包含固定 GoAccess1.12 静态 Linux x86_64 ELF、操作员入口、nginx planner及其依赖、生成器和资源guard、service/timer、轮转配置和第三方版权说明。manifest逐文件记录SHA256，外层归档另有独立SHA256。构建工具不下载二进制或执行未核实输入，VPS不需要安装编译工具链。

root执行前必须先将归档复制到 `/root` 下的私有目录，按本地交付记录/本页最终记录的预期SHA256核对复制后的归档，再解包。不能只信任同一个admin可写staging目录里的checksum文件，也不能直接以root运行该目录的Python或Shell文件。解包后校验 `SHA256SUMS`，操作员入口还会检查root所有权、不可被其他用户写入、常规文件与清单一致性。

本次交付（2026-11-08）：

- VPS目录：`/var/www/cirno11/staging/traffic-root-20261108-e112cc9a4035/`，admin所有0700。
- 归档：`traffic-root-20261108-combined.tar.gz`，828,521 bytes。
- 外层SHA256：`e112cc9a4035432e51ba6cc518093d82c4de8de3f0f89b767a6209e9662e9668`。
- manifest SHA256：`0a6127bc5778f53a0d09ad78d4b7eac10ce2fef338a6ab7efc00f7ce16e31c02`。
- 目标静态ELF SHA256：`a7af27fd7c4c5e6ac7104612459cd7f0fe3ea1207de7b2a811ae320e7dd67cf2`；目标VPS上admin身份经5秒timeout实际执行 `--version`，返回 `GoAccess - 1.12.`、exit0。仅staging验证，没有系统安装。

以root身份执行下面的完整子shell；SHA不匹配时会停止。预检退出码2只结束子shell，不退出你的root会话：

```sh
(
  set -eu
  umask 077
  traffic_root_dir=/root/cirno11-traffic-e112cc9a4035
  install -d -o root -g root -m 0700 "$traffic_root_dir" "$traffic_root_dir/bundle"
  install -o root -g root -m 0600 \
    /var/www/cirno11/staging/traffic-root-20261108-e112cc9a4035/traffic-root-20261108-combined.tar.gz \
    "$traffic_root_dir/package.tar.gz"
  cd "$traffic_root_dir"
  printf '%s  package.tar.gz\n' 'e112cc9a4035432e51ba6cc518093d82c4de8de3f0f89b767a6209e9662e9668' | sha256sum --check -
  tar --no-same-owner -xzf package.tar.gz -C bundle
  cd bundle
  sha256sum --check SHA256SUMS
  python3 traffic-operator.py preflight
)
```

新版包只读检查已确认当前VPS支持combined。root预检应显示 `resourcePolicy: memory-swap-combined`、`memoryAndSwapLimitBytes: 134217728`、`cgroupVersion: 1`、`runtimePlatformCapable: true`、`runtimeLimitsValidated: false`。完整 `readyForApply` 仍以root实际检查可信目录、二进制、磁盘与工具后的输出为准；非true时先处理reasons，不忽略或force。platformCapable不表示诊断unit已运行或已经验证限额。

## Root 命令顺序

1. 按上面的实际交付记录复制、校验、解包到root私有目录。
2. 在可信包目录运行 `python3 traffic-operator.py preflight`。这是只读检查，退出码2表示存在配置前置阻塞；查看 `reasons`，不继续强行apply。
3. 预检ready后运行下面的plan命令。plan只写私有候选和差异，不改在线文件：

```sh
python3 /root/cirno11-traffic-e112cc9a4035/bundle/traffic-operator.py plan \
  --plan-dir /root/cirno11-traffic-e112cc9a4035/review
```

4. 审阅review目录中的 `nginx.diff`、`logrotate.diff`、`environment.candidate` 和 `plan.json`。确认策略为combined、合计上限134217728且只有诊断相关变更后，复制plan打印的 **nextCommandShell** 执行apply。命令包含本次实际planSHA；源文件、包或候选变化会拒绝，需要重新生成审阅计划。
5. 应用成功后运行配置验收：

```sh
python3 /root/cirno11-traffic-e112cc9a4035/bundle/traffic-operator.py verify \
  --plan-dir /root/cirno11-traffic-e112cc9a4035/review
```

检查实际nginx验证、轮转验证、文件漂移和service/timer状态。`runtimeLimitsValidated:false`及`apiDeploymentSeparate:true`表示资源试跑与后台发布尚待完成，不能据此开启timer。

apply安装诊断文件后保持service停止、timer未启用，不会切换release、重启API、安装系统包或打开公开报表。私有owner目录和采集起点由降权到admin的helper创建，root不跟随admin可写目录里的链接执行chown。

## 失败与回滚

变更前的root私有备份及journal位于本次plan目录。apply失败时尝试还原本次文件和ACL；若还原也失败，必须保留可重试的恢复状态，不能当作已经回滚成功。

使用同一个可信包回滚：

```sh
python3 /root/cirno11-traffic-e112cc9a4035/bundle/traffic-operator.py rollback \
  --plan-dir /root/cirno11-traffic-e112cc9a4035/review
```

只恢复已记录且未漂移的诊断配置，保留原始访问日志及owner数据；与备份不一致时停止并交操作员处理，不能覆盖后续其他变更。

## 验证记录

`python3 scripts/ops/test_traffic_operator.py` 31/31通过；`python3 scripts/ops/test_traffic_bundle.py` 9/9通过。runtime25项中23通过、2个专用VM集成跳过。独立代码审查已关闭所有Critical/Important；新增combined策略/budget入planSHA、旧plan拒绝/安全回滚、verify不会误标旧策略，保留此前首次安装、幂等、漂移、owner/symlink、无pycache、可重试恢复、固定FD/ACL mask和umask077验证。实际新归档已做builder/operator清单校验及临时文件系统plan→apply→verify→rollback联调；系统命令使用受控runner，不冒充线上root验收。

新版logrotate/helper已通过真实、非特权Linux容器nginx/logrotate/ACL/gzip集成7项；保留nginx:root0770目录，在umask077下验证admin可读、压缩归档可读、外部symlink不授ACL、原masked-user权限不被扩大。没有再启动privileged容器或修改binfmt。早期专用VM前置门槛已由站主明确豁免；后来以真实root受限试跑、生产轮转及已启用的waiting状态验收，没有用“脚本准备完毕”代替生产证据。

具体交付证据在本地 `output/deploy/traffic-operator-bundle/` 的 `combined-bundle-evidence.json`、`combined-archive-integration.json`、`combined-platform-preflight.json`、`combined-remote-verification.json` 及二进制构建记录；服务器staging只是交付文件，不是生产release。只读目标检查以admin UID1000执行，rootPreflightExecuted=false，未向登录cgroup写入限额；没有安装GoAccess到系统目录、改nginx/logrotate、reload或启用定时任务。旧staging保留并用SUPERSEDED-BY-COMBINED.txt标记过期。
