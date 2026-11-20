# Design

## Context

动机见 [proposal.md](proposal.md)。扫描时 `App.tsx` 为 702 行，`AdminApp.tsx` 为 1,035 行，`app.css` 为 2,576 行；行数只是导航信号，不是拆分验收指标。

公共入口使用生成数据、自有 History 导航、按路由异步导入后台与实验页面。文章页在客户端 payload 可用前保留独立静态正文；后台既有条件挂载面板，也有通过 `hidden` 保留挂载的地图面板。文章样式还服务于后台预览。现有测试存在从 App 导入 Home、直接读取 app.css 的耦合。

性能方法以 [LOADING_PERFORMANCE.md](../../../../resources/LOADING_PERFORMANCE.md) 为准。旧 v6b 等结果不代表重构开始前当前代码。此前扫描类型检查通过，Node27 下测试 410 通过／22 失败，报错主要为 Node22 SQLite 原生 ABI 不匹配，另有运行测试超时；这不是本变更的通过基线。实施前须在受支持运行时复测，不为消除环境失败修改业务代码。

当前四个活动变更涉及发现／发布、首页／阅读、Azure 照片及留言，仍有待验收任务。实施前读取当时最新状态，记录重叠与基线；本变更不能替它们勾选、改写或归档。

## Goals / Non-Goals

**Goals:**

- 让页面与管理功能具有明确依赖方向，入口负责装配，功能模块拥有自身展示与局部状态。
- 保持 URL、内容、加载阶段、状态生命周期及视觉行为；按阶段形成可审查、可回退的改动。
- 将大小、传输、加载时间与功能回归共同作为交付门槛，具体契约见本 change 的 spec。

**Non-Goals:**

- 重写路由、引入全局状态框架、SSR、设计系统或改变产品交互。
- 改动 SQLite、内容存储、安全逻辑、发布事务、运维工具内部实现，或通过删除素材／功能减少加载量。
- 批量重写生成文件、第三方库和历史证据；清理本地私有数据；执行生产操作。

## Decisions

### 1. 按功能渐进迁移

选择按功能拆分，而不是仅格式整理或整体重建路由／状态系统。前者不能消除职责耦合，后者扩大行为和性能变化面。各阶段保持实现语义；发现既有 bug 单独记录，不混入机械迁移。

目标结构是导航示意，可因真实组件边界作局部调整，不按行数拆文件：

```text
src/client/
  App.tsx                     路由选择与装配
  public/
    layout/                   Shell、导航、侧栏、页脚
    pages/                    Home、BlogList、BlogDetail、Photos、Lab、About
    components/               已有实际复用的展示组件
    navigation.tsx            SiteLink、导航接口
    siteData.ts               公开生成数据入口
  admin/
    AdminApp.tsx              会话、全局提示与工作区编排
    posts/ photos/ lab/ friends/ publish/
  styles/
    tokens.css base.css public.css article.css admin.css
  guestbook/ carriage/ reading-radio/   保留现有功能边界
```

依赖方向为入口 → 功能模块 → 公共组件／纯逻辑／契约，页面不得反向导入 App。禁止通过聚合导出把后台、实验模块静态引入公共入口。公开生成数据维持同一实例和原有类型校验边界，不在迁移中改变数据格式或复制到多个模块。

先迁出已有组件，保留 props 和状态拥有者，再对确有耦合的状态提取 hook。不创建万能 utils 或无真实复用的表单框架。`shared/` 保持跨端契约与纯逻辑职责。

### 2. 冻结状态、加载和静态接管语义

- 公共导航保留 URL 过滤条件、Back／Forward、modified click、下载／新标签及 standalone game 的原生导航。
- 首轮页面拆分不新增路由级懒加载，不调整现有后台、文章阅读增强、留言、车厢、电台与首页动效的异步边界。
- 文章 payload、metadata、静态正文匹配／移除作为整体迁移；确认成功后恰有一份可读正文，失败时静态正文仍可读。既有未完成接管验收在原 change 中继续保留。
- 后台先拆 Photo／Lab／Friend 管理器，再迁文章编辑工作区；草稿、原始 slug、未保存提醒和预览请求的生命周期保持一致。
- 会话过期、发布轮询、全局反馈仍由明确的上层协调；地图保持挂载与其他 Tab 条件挂载不互相替换。避免组件定义移入 render 或 key 变化导致重挂载。

### 3. 样式先保持层叠，再隔离

先按原加载顺序分段提取，保留选择器、媒体查询、优先级及 DOM 类名。不可先把交错规则按名称归并而改变覆盖次序。确认等价后再合并冗余规则和调整入口导入。

token／base 与文章排版具有真实跨入口用途；后台预览显式依赖文章样式。静态文章在客户端增强前也必须有必要样式。后台专用 CSS 最后移到异步后台入口，前后同时检查公共、后台和留言管理按钮的实际计算样式。既有直接读 app.css 的测试改为读取实际样式集合，不删除断言以适应迁移。

### 4. 格式与 QA 单独整理

格式工具采用一套开发依赖和仓库配置，覆盖手写 TS／TSX／JS／CSS 与 QA；排除生成数据、vendor、内容及历史交付证据。格式化独立于逻辑和路径迁移提交，不混入规则自动修复；先建立 format/check 入口，不借机启用大量改变代码的 lint 规则。

QA 先保留脚本路径与参数，新增基础、静态发布、公共页面、实验、留言、运维专项的明确入口；命名与 prerequisites 记入 QA.md。仅提取浏览器启动、origin、超时配置、输出目录等共性，场景断言留在各脚本内。分类入口是编排，不吞掉退出码；仅写 JSON 的 reporter 必须显式读取每个 gate 并返回失败。平台、服务或真实凭据缺失须报告未运行；不能将其视为通过。

### 5. 建立当前版本的冻结对照

阶段 0 先形成不改产品的测量设施，能够外部观察两个构建。冻结同一测量脚本，再比较未经重构的当前源码和候选；若测量设施需要修正，两个构建全部用修正后的同一版本重测。

基线保存于被忽略的 `output/performance/<date>/client-refactor/`，记录源码 revision／dirty patch、lockfile、Node／ABI、浏览器、构建配置、内容和媒体 hash、逐文件 SHA-256 清单及测量脚本 hash。选用 `.nvmrc` 对应受支持环境并记录实际版本；两个构建使用相同运行时。保留正常 `build:static` 验证；性能使用同一冻结公开快照的生产 preview 构建，明确二者用途。两个构建流程共享输出，必须串行并分别冻结副本。实施检查发现带封面样本含约58MB原文图片，先做全部五次基线、最终又完整交错重测会重复大量相同流量且不能改善最终对照。因此迁移前须完成不可变源码／内容／构建冻结和全矩阵预跑，完整至少五样本的基线与候选统一在最终交错阶段采集；预跑不算性能通过证据。

媒体固定字节复用现有私有 fixture 回放方式，保留原 URL／正常缓存语义和所需真实图片；不能用不同照片或空白响应比较。后台用相同隔离 owner 测试服务／固定数据和统一登录准备，无生产凭据，不把登录网络差异混入工作区计时。验证码等外部依赖在两构建中采用相同 fixture 策略，独立真实网络验收不冒充受控计时。

### 6. 大小和时间是两类独立门槛

实施检查确认：`shared/azurePhoto.ts` 的纯校验逻辑同时出现在后台和电台的 emitted JavaScript 中，默认分包未复用它。将“构建设置完全一致”理解为禁止候选调整分包，会阻止模块重构消除这类实际重复。此处明确唯一例外：候选可以为经 emitted graph 证实重复的纯依赖增加 async-only cache group，最少两个异步消费者、复用已有 chunk，不向公共初始入口迁入后台校验代码。基线仍为原样冻结构建，不用新的分包配置重建或美化基线。编译器、依赖生产闭包、目标、压缩器和压缩参数保持相同；所有初始与异步 JS／CSS raw／gzip、实际传输与时序门槛不变。记录分包图和路由隔离结果，不能仅以更小总量替代逐项检查。

**构建清单：** 按真实 emitted dependency graph 计算入口初始依赖闭包；JS、CSS 各自统计 raw 与固定参数 gzip bytes，包含 vendor、shared 和内联代码／样式。对所有入口可达的异步资产另计算去重并集，不能以换 chunk 名称或搬入内联绕过计数。source map、许可证和非执行构建元数据单列，不混入可执行包统计。每项 candidate ≤ baseline，初始 JS 270,000 bytes 等既有绝对门槛继续独立执行。

**场景矩阵：** 按用户2026-11-12最新范围，选择首页、归档、带封面文章、摄影、Lab、后台登录、后台编辑、后台摄影8类代表入口，分别在1440×900/DPR1和390px/高DPR测冷／热各5次（两构建共320条观察）。About、Lab正文、留言、电台和车厢保留已完成的功能／视觉／资源隔离证据，不重复进行重媒体性能基准。适用的初始JS、首页LCP、首页总传输既有证据及启动CLS预算保留；不声称重新完成车厢全场景受控性能验收。

- home 用 LCP；普通页面用预先固定的主内容可见／可操作标记（不只测根节点）。文章同时记录首份完整正文可读时间与客户端接管完成时间，不等待正文原图全部传完。
- 车厢direct／SPA、地图／全部对象、移动guidance和电台继续使用已通过的专项功能、内容和加载隔离检查；本轮前端代表矩阵不重复计时重媒体实验。
- 后台区分异步登录表单、已认证编辑工作区和摄影面板可操作；普通页面以DOM／内容／控件就绪为准，首页LCP和文章首屏图片仍需解码，其他图片完整性由独立功能证据保障。
- 每场景至少五个冷上下文样本及各自同上下文 warm reload；同一内容状态和操作序列。统一 150ms RTT、200,000 B/s 下行、93,750 B/s 上行、4× CPU，保留原有测量边界。车厢 SPA 从独立冷上下文开始。
- 按用户2026-11-12最新指示，主要测前端加载，不再把约59MB文章原图全部下载作为验收。稳定传输门槛统计完整的HTML、JS、CSS、JSON/API数据和字体响应；criticalBytes仅诊断就绪时已收到的部分字节，不作为包增长判定，因为不同就绪时刻可能截取同一响应的不同比例；媒体已观察字节另列，不用于声称包体积收益。就绪后等待前端依赖全部完成且静默500ms（最长15s）；不等待背景原图。首次可读、接管、可操作、LCP与必要首屏图片解码仍按相同受控profile计时，原图/正文/地图完整性沿用已通过功能证据。冷上下文与同上下文前端就绪后warm reload保持一致。

**波动处理：** 初始完整序列按 baseline／candidate 成对交错且串行执行，记录逐样本与中位数、max（五样本时的描述性长尾，不宣称可靠 p95）、CLS 最大值及失败请求。每个时间中位数必须不增加。出现中位数、max 或 CLS 恶化后，再做两个完整成对轮次并交替构建先后顺序，保留并合并全部有效样本；合并后中位数仍增加即失败。若同一尾部／CLS 指标在两个复测轮次都恶化，视为可重复退步并失败。其他未能解释的差异保持待验收，不以噪声名义自动放行；无百分比回退容差、无挑选最快轮次。所有失败样本独立列出且阻止通过，基础设施故障也须保留并先解决。

**完整性：** 原文 HTML／内联媒体、manifest 身份和选择、图片实际解码、布局比例与预期可见对象均检查。不能通过漏图、隐藏正文、推迟应可操作内容或延迟 readiness 标记获得更优指标。新标记必须外部验证并对 baseline/candidate 同样应用。公网测量另列，不替代受控比较。

基线本身若不满足既有绝对门槛，记录为待解决阻碍；不能上调门槛或冒称基线已通过。候选交付必须同时满足现有绝对门槛和本变更相对门槛。

## Risks / Trade-offs

- [组件迁移重置草稿或地图输入] → 分阶段保留状态拥有者和挂载模式，用切换／返回行为验证。
- [CSS 重排改变移动布局或后台预览] → 初轮保持级联顺序，检查 1440／768／390px、200% 缩放及焦点状态；性能前先验证布局和解码。
- [拆分改变 chunk graph 或 CSS 总大小] → 每个结构阶段检查入口闭包和异步并集；性能失败必须修正，即使代码更整洁也不交付。
- [严格不退步受机器负载影响] → 固定环境、串行交错、多轮完整证据；未解决的测量波动阻止验收，不默认豁免。
- [QA 抽象削弱断言] → 只复用基础设施，保留故障、恢复和资源隔离断言及失败退出语义。
- [完整矩阵成本较高] → 日常阶段仅运行受影响场景；最终完整矩阵不可用单次 smoke 替代。

## Migration Plan

1. 核实活动变更、受支持运行时与测试结果；先完成测量覆盖、全矩阵预跑并冻结当前版本、内容、基线构建。完整基线采样在步骤7与候选交错执行。
2. 独立加入格式配置与整理提交，确认基线行为一致。
3. 逐页迁移公共前端，先保留异步与状态边界；同步调整真实受影响测试入口。
4. 迁移后台管理器与文章工作区，验证会话、草稿、预览、Tab 和发布状态。
5. 分段拆样式，等价后隔离后台 CSS；执行相关视觉和资源图比较。
6. 收拢 QA 入口与通用设施，更新 ENGINEERING／QA／LOADING_PERFORMANCE 和必要 AGENTS 导航，保持地图短小。
7. 顺序执行完整检查、静态／preview 构建、release 验证、功能／视觉矩阵及完整性能对照；写明未运行项和既有任务状态。

每阶段独立提交或提供可分离补丁；逻辑、格式和纯移动分离。失败时回退对应阶段代码与导入，不触碰内容、数据库、媒体、密钥或已有不可变发布。文档完成不等同实施或生产上线。

## Implementation-discovered acceptance blocker: publish state persistence

Final static smoke reproduced an existing ENOENT when concurrent build-log callbacks wrote/renamed the same state.json.next. To make the mandatory static publish/rollback gate reliable, this change permits one narrow server exception to the non-goal: serialize this PublishService instance's state-file writes, retaining atomic rename, state schema, release switching and rollback behavior. Add a concurrent-output regression test before implementation. This exception does not change frontend frozen builds, content, performance gates or production state; production operation remains out of scope.


## User-directed scope correction — 2026-11-12

User explicitly requested stopping the full-original-media workload and focusing on frontend loading speed. This overrides the earlier all-resource settled-page boundary, which made20 large-photo cold samples alone take about100 minutes. Keep the same immutable builds, paired samples, viewport/network/CPU, readiness semantics, code/style size gates and timing non-regression rules. Frontend collection excludes image/audio/video response bodies from transfer gates and quiet detection; required first-screen image decoding remains a readiness prerequisite. Existing same-v4 completed home whole-page transfer samples retain separate absolute600kB evidence; scene critical dependency totals retain their original semantics. Earlier all-media runs are preserved and labeled superseded by the user's scope correction. No media/content is removed or mocked to improve results.


The frontend-focused representative matrix is home, archive, one covered article, photography, Lab, owner login, owner editor and owner photography. It covers every changed loading boundary/module family without repeatedly timing the same article component or unchanged experiments. About/Lab body, guestbook, radio and carriage retain full functional/visual/isolation evidence, not repeated performance runs in this refactor. Home LCP and article-cover/first-screen imagery remain decoded prerequisites; other route markers represent DOM/content/control usability, while image completeness is verified separately. Five paired cold/warm attempts on desktop/mobile remain required (320 observations per full round). Earlier all-resource full-matrix language is superseded by this user-directed scope. Applicable initial-JS, home LCP, home total-byte evidence and startup CLS budgets remain; no new full-room media benchmark is claimed.

### Analysis correction after frontend-scope collection

Review found two mismatches in analysis, not product regressions: the original absolute CLS<=0.1 gate applies to home/carriage, not every newly measured route; the covered article has baseline=candidate CLS1 in affected profiles and remains reported existing debt with strict relative checks. Also readiness-time partial received bytes cannot establish dependency/package growth. Keep them diagnostic, enforce complete frontend quiet-boundary transfer plus emitted raw/gzip gates independently, and retain all original failed reports. Timing non-regression and repeat rules are unchanged. Apply this analysis correction to the same immutable raw observations only after collection completes; do not alter capture code or restart measurements.

### 2026-11-20 启动链路优化

静态文章由浏览器提前解析，封面和第一张正文图保留原请求优先级。其余正文图只在静态文档加低优先级提示，保留 URL、作者属性、加载方式和正文 JSON。发布校验比较完整正文，兼容历史原样正文及仅添加该提示的新文档。通过站内导航进入文章时正文负载沿用原格式。

登录后文章列表随其独立请求就绪，关于和发布状态继续各按原有错误及轮询语义处理。候选仍遵守包大小、完整传输和同条件时序门槛。

### 2026-11-20 站主批准的当前功能预算

保留前述历史基线、结果和严格比较器。最终验收使用当前同功能的优化前构建，锁定与候选相同的 Node、依赖、公开内容和媒体。此前设计中的历史零增长和零时差用于复现旧结论，本次交付以规格中的当前预算和 `compare-frontend.mjs --current-budget` 为准。

当前异步 JS 实测约 521 KB raw / 141 KB gzip。以 550 KB raw / 150 KB gzip 限制总量，同时保留同功能相对门槛。Caeloris 解析依赖另按实际请求路径计量，覆盖共同入口、FIT、KMZ 和混合上传。保持首页、普通后台和打开文件选择器时无解析器下载。时序范围吸收相邻帧和浏览器调度的小差异，绝对截止值限制各入口的用户等待，同时保留失败样本、原 CLS 和绝对预算。
