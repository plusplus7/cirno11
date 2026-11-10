# Design

状态：三类展示范围已由站主确认；离线库与实现方式已随站主明确要求实施本变更而获确认。实施进度以tasks.md及implementation-evidence.md为准。独立builder-check已完成，未发现需补充的重要问题。

## Context

见proposal的用户范围：IP归属地、每条热门路径Top3地区、全站地区排行三者都要。前置变更 `add-private-goaccess-diagnostics` 已上线并完成27项验收，尚未归档。本设计是新变更，不重启或改写该实施流程。

现有快照把IP和路径分别截断为Top N，不能从它们反推联合分布。原始专用日志/规范化临时输入同时有IP和路径，仍可在原始7天窗口、同一采集起点内补算地理统计。旧混合日志仍不导入。

VPS实际为CentOS8、Python3.6.8、SQLite3.26.0（stdlib sqlite3已只读确认可导入）、Node22；约808MiB RAM，可用磁盘900,419,584 bytes。当前真实分析整组峰值约24MiB。原service只有20秒ExecStart分析阶段；逐阶段总预算90秒，120秒是整组验收上界，不能为地理功能另加phase。AF_UNIX限制、CPU25%、RAM+swap128MiB、输入/工作区32MiB、快照5MiB、512MiB空闲门槛全部保留。

## Goals / Non-Goals

**Goals:**
- 在一份原子快照里提供三类准确请求聚合，兼容旧消费者。
- 支持IPv4/IPv6、可用的国家/省市和明确的未知/部分精度。
- 用可验证的小内存离线实现，维护有界临时聚合与版本化数据。

**Non-Goals:**
- 精确个人位置、街道、经纬度地图、个人跨路径历史、ASN/ISP排行、在线IP查询API。
- 升级全局Python/OS、增加常驻数据库或进程、调整nginx采集边界、扩宽现有限额。
- 自动跟随master下载数据库、增加数据库更新cron、提交其他脏工作区或修复累计OOM归因/旧偶发timeout根因。

## Decisions

### 1. 离线ip2region与批量C reader（作者推荐，待设计确认）

采用官方C99 reader构建一个固定版本的Linux x86_64静态批量helper，在本地构建并核验，不在VPS编译。每次分析最多一个helper，使用文件查询和两份512KiB向量索引，不把整库载入堆内存、不逐IP启动进程。IPv4/IPv6数据库使用同一版本清单。

2026-11-09官方元数据的候选库大小为11,122,714和37,277,813 bytes，合计约46.2MiB。它们不是内存预测：文件页缓存、父进程、helper和临时聚合均计入同一cgroup，必须重测。

考虑过的方案：
- ip2region：中文国内归属地、较小成对库、轻量文件reader；内置数据不定期更新，需显示版本/构建时间。
- DB-IP City Lite：免费、按月更新，要求结果页署名链接；当前MMDB约121MB，更新临时空间更紧。Country版不足以满足省市。
- GeoLite City：体积可考虑，但需要账户/license key和持续更新管理。
- 在线API与打开页面即时查询：会增加访客IP外发、配额/延迟依赖，并违反现有离线与网络限制，不采用。

官方Python包要求>=3.7，不直接安装到现有3.6；兼容移植和Node批量worker可行但分别增加维护/运行时开销，当前不选。若C方案无法构建或实测不达标，先更新本设计，不静默换架构或放宽预算。

### 2. 数据库单独存储，固定来源与原子版本

目录为 `/usr/local/share/cirno11/traffic-geo/versions/<dataset-id>/`，含v4/v6 xdb及manifest；root所有、admin只读（目录0750 root:admin，文件0640）。`current`为root控制的原子版本指针。生成器一次捕获具体版本，helper只使用该版本，不在一次报表中跟随变化的指针。

固定完整上游commit/发布标识、来源URL、两库SHA256、文件长度、头部IP版本/创建时间、reader源码和binary SHA及许可说明，不能运行时下载。首个安装版本在1.1任务固定。正式安装的成对数据库上限64MiB，helper上限4MiB；更新预检计算现库、新库、上传/解压临时包及回滚副本的真实并存峰值，操作完成后仍须至少512MiB空闲。库不计入32MiB分析工作区，但不能因此逃避磁盘预检。

不保留无限历史数据库；最多活动版本和一个回滚版本。删除任何旧交付/回滚目录须遵守既有授权边界，不自动清理无关release、媒体或日志。首版手动审核更新，显示数据构建时间，内置库不保证按月新鲜。

### 3. schemaVersion1增加独立可选geolocation扩展

保持现有base `schemaVersion:1` 和五个 `panels` 键，不向该map增加新键，避免现有生产者的严格键校验。增加可选顶层 `geolocation`，自身 `schemaVersion:1`，包含：
- `availability`: ready / disabled / unavailable；未出现扩展的旧快照由新UI解释为尚未生成地理信息。
- `generationId`、provider、datasetId、v4/v6校验值与构建时间；ready时必须匹配base generation。
- `ips`：对已展示IP的逐行location及precision/kind，不复制IP→路径历史。
- `regions`：全站地区Top N（默认同panelLimit200），有limit/reachedLimit和地区请求数、字节；百分比由原始整数在UI计算。
- `paths`：每条已展示热门路径的Top3地区（limit3/reachedLimit），含原始请求数和该路径unknownRequests。
- `locatedRequests`和`unknownRequests`：ready时之和必须等于base summary.requests；unavailable时为null且不伪装全未知或零数据。

新API严格验证扩展形状、长度、计数、唯一键、覆盖和同代关系；旧API白名单重建base时自然忽略扩展。新API能读取旧快照；旧API回滚后仍能读取新base。缺失扩展、数据库不可用、地址未知分别显示，不混淆。若present扩展损坏，API返回既有安全invalid状态，不直接向前端透传未校验字段。

### 4. 同窗全量请求聚合，使用有界临时SQLite

先复用原生成器产出base和完整规范化临时输入，确定展示的Top IP及Top路径。释放不再需要的完整GoAccess中间结构后，第二次流式读取同一已捕获输入，按每条请求IP查询地区。不能读取已截断的IP面板来分摊地区，也不能按相同文本去重。保持原始window、采集起点、query剥离和媒体/诊断排除。

所有匹配请求进入全站地区计数；仅对最终展示的Top路径存储路径×地区计数，避免为不展示的路径建立交叉表。精确计数写一次性SQLite文件（标准库，无新服务），同一私有32MiB工作区内，缓存不超过1MiB，禁用WAL/journal；数据可丢弃，不作断电恢复数据库。max_page_count按剩余工作区（扣除输入、旧产物和待写快照预算）设限。SQL仅使用有索引的逐键插入/累加/查询，禁止ORDER BY/GROUP BY/临时表引发不可见的排序spill；排名用Python固定大小heap从有界cursor流式计算，避免SQLite打开后立即unlink的临时文件逃过目录体积检查。可见索引/副文件仍须计入工作区。IP LRU最多4096项；全站地区最多8192键、路径×地区最多32768键，触及容量门槛以既有workspace-limit失败并保留旧快照，不发布近似Top3。

固定排序为请求数降序、规范地区key升序；地区key由countryCode/province/city/precision构成，避免同名城市跨国家合并。Top3和Top N之外计数不丢失：路径比例分母是全部路径请求，全站比例分母是全部匹配请求；未知请求独立显示，不参与“已知地区Top3”，不把Top3归一化为100%。

公共IP未命中、私网/保留地址及缺失城市字段均由明确kind/precision表达。占位0/空字符串不显示为城市；缺省市时显示可得层级，国家级与城市级记录不冒充同一粒度。

### 5. 错误处理与资源限制

若启动时未配置、缺失或损坏可选数据库，base可继续完整生成，地理扩展明确disabled/unavailable（含固定reason），不复用上次地区、不将全部请求标成未知。地址未命中有效库则计入unknown，属于有效统计。

一旦启用并验证成对数据库后，helper异常退出/信号、读库或协议错误、SQLite/输入/输出/工作区超限，以及任务超时/OOM都使整次任务失败、保留旧快照；不把资源失败吞成地理降级。helper输入通过私有pipe传递，响应逐条有序绑定请求，输出/行长有上限，stderr不进入状态或journal；统计主进程只输出固定安全状态。所有临时文件0600、锁与清理复用现有机制，不添加service phase。

### 6. 后台呈现

沿用当前样式和表格，IP行加“归属地区”，热门路径行加“主要来源地区Top3”，另加“来源地区排行”。保留完整IP/路径，不仅靠hover展示；地区名称和计数可换行，移动端仅表格内部滚动，390px文档不得横向溢出。已搜索ui-ux-pro-max的表格溢出规则，不重新设计全站视觉。

显示国家/省市、请求数、百分比和未知请求；整体说明IP归属地是网络出口估计，VPN/代理/机房及数据版本会影响准确性，不能定位人或住宅。显示库来源/构建时间；外部来源链接不携带查询IP，不嵌外部脚本、图片、地图或追踪请求。

### 7. 迁移、回滚与已有源码差异

先部署可读有/无扩展的API/UI，保持旧快照可读；准备具有独立SHA256认证锚点及逐文件哈希清单的新版root包与明确差异（不宣称密码学签名）。root操作员停timer并确认service停止，再安装数据库/helper/生成器配置，保留原日志、采集marker和最新报表，进行一次实际受限生成与鉴权/页面验收后恢复hourly。SRE准备，agent不代用户root；不混用已交付的e112 SHA、旧trial的源码锚点与新文件。

本地generator已含一处尚未上线的resources→interrupted分类修正；新包会包含该已测试的小修正，必须在发布diff中单列并保留回归。累计OOM单次归因和旧交互trial偶发timeout根因仍不在本变更范围，不能借此宣称已修复。

回滚先停timer/服务，再还原有校验/无漂移的旧生成器、配置、helper/数据库指针和原API/UI；新版扩展仍可由旧API忽略，保留所有原始日志、marker与现有base快照。不得重置采集时间、清空快照或用新库冒充旧版本。新库首次失败不得自动启用，原功能与旧快照继续可用。

## Risks / Trade-offs

- IP归属地不等于真实位置、库更新不定期：显式精度/未知/来源日期，不展示地图精确点或推测住所。
- 全量IP与地区笛卡尔积：二次流式输入、只聚合展示路径、有界LRU/SQLite页数/键数，预算不足失败保旧。
- 实际20秒分析阶段：冷/热、高唯一IP、IPv6和接近32MiB输入压力验证，不能根据官方benchmark或索引大小断言可用。
- 数据文件约46MiB但页缓存也记账：实测完整cgroup峰值，不能只报helper heap或只测GoAccess。
- 更新并存占盘：实施时固定真实清单、压缩包上限与峰值预检，低于门槛拒绝更新；数据库不放公开路径或分析临时目录。
- repo与生产均有未提交改动：以实际生产基线对比精确feature overlay，不发布其他地图/内容变更，不顺带提交或归档其他工作。

## Research Sources

- [ip2region能力、缓存与数据更新](https://github.com/lionsoul2014/ip2region)
- [Python版本要求](https://github.com/lionsoul2014/ip2region/blob/master/binding/python/pyproject.toml)、[官方C reader](https://github.com/lionsoul2014/ip2region/blob/master/binding/c/README.md)
- [数据文件元数据](https://api.github.com/repos/lionsoul2014/ip2region/contents/data)、[许可](https://github.com/lionsoul2014/ip2region/blob/master/LICENSE.md)
- [DB-IP Lite许可/更新](https://db-ip.com/db/lite.php)、[City体积](https://db-ip.com/db/download/ip-to-city-lite)
- [GeoLite账号要求](https://dev.maxmind.com/geoip/geolite2-free-geolocation-data/)、[IP定位准确度限制](https://support.maxmind.com/knowledge-base/articles/maxmind-geolocation-accuracy)
