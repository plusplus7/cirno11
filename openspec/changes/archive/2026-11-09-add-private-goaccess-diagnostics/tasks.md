# Tasks

## 1. 数据契约与采集配置

- [x] 1.1 定义版本化快照、任务状态、面板限制和时间覆盖契约，使用成功、空数据、损坏、超限 fixture 验证解析与拒绝行为。
- [x] 1.2 准备只修改实际主站 HTTPS 的独立日志配置及回滚差异，加入去查询 URI、请求耗时及正确转义；以 IPv4/IPv6、引号、伪造 XFF fixture 验证 GoAccess 格式和真实 IP 信任边界。
- [x] 1.3 准备 daily / rotate 10 / compress 的专用轮转和 ACL/reopen 配置，验证不双写、不改变媒体/其他 listener，并用临时目录验证轮转后读取权限；记录配置审阅与 nginx 验证命令。

1.3 root交付补充：新增FD绑定的log-acl helper后已重跑非特权Linux实际nginx/logrotate/ACL/gzip集成，7/7通过；新增nginx-owned目录、umask077、外部symlink和masked-user验证，不沿用旧配置的验收结果。
- [x] 1.4 创建 `resources/TRAFFIC_DIAGNOSTICS.md`，记录已调查的线上基线、统计口径、日志边界和待确认版本，从 AGENTS.md 链接并检查引用可达。

## 2. 有界离线生成

- [x] 2.1 实现流式选窗与输入枚举，按北京时间选当前及前六天；用跨时区、gzip、轮转竞态、重复文件身份和短覆盖 fixture 验证完整性，不能按相同行文本去重。
- [x] 2.2 固定并验证支持的 GoAccess 版本和 JSON 映射，去查询、禁用 DNS/GeoIP/UA 明细；用真实二进制及已知输入验证 IP/路径/状态/字节/耗时/访客口径与错误路径归集，明确未知字段失败行为。
- [x] 2.3 实现非阻塞互斥、32 MiB 解压输入上限、5 MiB 快照上限、32 MiB 私有工作区和 512 MiB 磁盘门槛；注入并发、超限及低磁盘条件验证只影响诊断任务且不发布残缺结果。
- [x] 2.4 实现同目录原子替换、固定大小状态及安全临时清理；用解析失败、断电式进程终止、写盘失败和损坏文件测试验证旧快照保留、无零流量伪报、错误不含查询凭据。
- [x] 2.5 准备 systemd oneshot/timer 和失败收尾机制，强制整组RAM+swap合计128 MiB、120秒、单线程/25%单核CPU与低优先级；v1采用站主已选择的显式combined策略，v2可RAM128MiB+swap0；经实际VPS原始unit单次受限试跑验证guard限额、整组指标、耗时、状态更新和锁释放，记账不可靠时禁止启用。
- [x] 2.6 更新运维文档，给出手动受限试跑、版本检查、限额、目录权限、调度、轮转及故障处理命令；按文档在隔离环境完成一次生成和失败恢复。

2.5 当前验收：站主明确要求“不用测试oom 超时”，取消故障注入及专用VM前置门槛。保留所有资源守卫；通过VPS原始unit单次受限试跑验证本轮指标、耗时、产物及锁释放。未执行的故障注入记为豁免，不计作通过。

用户后续已明确采纳兼容策略；以下新增任务完成前，不再把旧strict包当作当前可执行交付。

- [x] 2.7 用TDD实现显式memory-swap-combined的v1守卫、合计上限/层级/CPU验证与峰值/OOM指标；保留strict默认及v1拒绝，覆盖缺控制器、超限、子层级记账、未知策略、写失败和不写祖先，记录新unit实际内核验收仍待root执行。
- [x] 2.8 同步root operator的plan/env/preflight与控制器capability检查，区分平台能力和unit实际限额；验证v1可预检、缺记账拒绝、策略入plan哈希，并完成独立安全审查。

## 3. 鉴权 API 与后台展示

- [x] 3.1 新增 `/api/traffic-diagnostics` 只读接口，置于现有 owner session 鉴权后；验证匿名/过期 401、所有响应 no-store、固定路径读取、有界 schema 校验和无任何请求触发分析。
- [x] 3.2 实现 missing/empty/failed/skipped/stale 状态与安全错误响应，测试 2 小时陈旧边界、旧成功快照加最新失败及任务中断，确保不泄露路径/凭据且区分缺失与零访问。
- [x] 3.3 在后台增加“访问诊断”，按需读取快照，展示概览、趋势、IP/路径/错误排行、状态分布及毫秒耗时；验证全 IP 文本、排序、Top N 提示、加载/重试和移动端可读性。
- [x] 3.4 加入数据截至/生成时间、北京时间窗口、采集起点、媒体缺口、近似访客及缓存/机器人/站主流量说明；浏览器验证这些说明可见且“重新读取”不启动任务。
- [x] 3.5 验证恶意路径/UA 不执行脚本、查询不进入输出、注销清空数据、私有产物不进入静态 release/media、普通公开页面不请求诊断模块；保留现有 CSP/frame 策略。
- [x] 3.6 将 UI/API 验收方法补充到资源文档和 QA 地图，运行相关测试及 `npm run check`，记录命令与结果。

## 4. SRE 受控上线与整体验证

- [x] 4.1 由专门 SRE 在生产变更获明确授权后复查 CPU/RAM/磁盘、OS/软件源、GoAccess 依赖占用、systemd/cgroup 能力与权限，交付实际配置差异、安装命令和回滚目标；未满足资源强制限制则停止启用。
- [x] 4.2 有权限的操作员备份并应用专用日志及轮转配置，执行 nginx 验证/reload；以主站/重定向/其他 listener 实际请求证明日志隔离和轮转后可读，记录 collectionStartedAt，禁止导入旧混合日志。
- [x] 4.3 按仓库发布流程部署 API/后台，调度保持禁用；运行一次受限真实日志试算，记录整组峰值内存、耗时、输入/输出大小和磁盘余量，确认符合所有设计预算后再继续。
- [x] 4.4 完成公网已登录查看、匿名及过期拒绝、公开路由与现有后台发布/媒体回归，验证成功后启用 hourly timer 并检查首轮调度状态；记录实际 release、配置备份及回滚命令。
- [x] 4.5 核对既有隔离停用/回滚及磁盘不足恢复证据，验证生产安全停用步骤，完善实际版本、限额证据、局限和排错记录；运行 `openspec validate add-private-goaccess-diagnostics --strict`。站主已豁免OOM/超时故障注入，不将其列为完成前提。
- [x] 4.6 准备root操作员preflight/plan/apply/verify/rollback脚本，复用既有planner与防漂移逻辑；用临时文件系统和受控命令验证root所有权/包校验、失败恢复、幂等、精确回滚及默认不启用服务，并完成独立代码审查。
- [x] 4.7 准备带逐文件manifest和外层SHA256的离线交付包及简短root操作命令，包含与VPS架构兼容的固定GoAccess1.12；验证归档无越界/符号链接、篡改拒绝、ELF版本/依赖，并在安全staging交付文件与实际校验值，不把staging当生产启用。
- [x] 4.8 根据站主已采纳的兼容策略重建离线包，在新SHA前缀staging交付并核对manifest/二进制/只读平台检查，更新root实际命令和旧包过期说明；不代用户执行root配置或启用。
- [x] 4.9 准备VPS单一bootstrap入口，固定已核实的combined归档SHA，完成安全复制/提取、root可信清单、预检/差异/TTY确认/apply/verify及固定rollback；通过临时FS故障/篡改/幂等测试和独立安全审查后上传，提供入口实际路径、独立SHA与一条root执行命令，不在准备期间执行生产root。

4.1–4.5 当前状态：27/27实施任务已验收。root真实试跑、站主后台查看、正常生产轮转、定时启用以及首轮自然触发成功均已确认；SRE独立只读复核。首轮2026-11-09 11:00:30北京时间触发，11:00:31新快照，Result success/退出0；timer LastTrigger及service/attempt/journal同invocation，三份产物同generation，API ready且不陈旧。timer enabled/active/waiting，下一轮12:00:29。不把手动试跑或站主豁免的OOM/超时注入当作定时执行证据。agent未代操作员执行生产root或人工触发。

4.3 已完成：后台/API发布至 `20261108-traffic-api-152658-dirty`，候选342项测试、类型检查、生产构建及内容/地图字节比对通过。实际试跑4.538秒、整组RAM+swap峰值23990272 bytes、输入21729/输出8016/工作区8288 bytes，磁盘余901488640 bytes，CPU配额0.25，限额和锁释放验证通过。公网owner200 ready与磁盘同generation，111请求/12近似访客/623896字节/4错误；匿名及过期401，均no-store。用户实际浏览器确认显示正常，之后已完成4.4定时启用及waiting状态检查。详见 `implementation-evidence.md` 及 `resources/DEPLOY_2026-11-08_TRAFFIC_API.md`。

4.2/4.4 最终证据：用户收尾脚本校验4个配置/helper SHA通过，压缩归档逻辑121761 bytes等于原active，新inode已更换、active164 bytes且admin可读，gzip完整、marker不变；SRE复查一致。启用时的 `post-finish-readonly.json` 只证明排程。后来 `first-scheduled-run-readonly.json` 独立确认首轮自然触发，guard实际合计峰值24891392 bytes、限额134217728、CPU0.25，新报表472请求/109近似访客/9错误；owner API与磁盘一致且不陈旧。已分别记录启用和首轮执行证据。

4.5 已整合隔离精确回滚/失败补偿及低盘保旧证据，fresh三项针对性回归通过，strict validate通过。生产观察到oneshot自动结束、锁释放、timer停用及公开/API健康；未把自然退出当作stop命令实跑，也未执行生产回滚或低盘/资源故障注入。已记录故障分类和累计OOM计数的局限。

## Workflow follow-up

- 实现、验收及上线记录完成后，再按仓库流程归档变更。
