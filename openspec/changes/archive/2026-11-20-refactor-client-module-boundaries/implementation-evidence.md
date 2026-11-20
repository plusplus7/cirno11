# Implementation evidence

## Baseline source and runtime — 2026-11-10

- Current product revision: `c91b03669ad5de7a8d6a9cc91712aab2a2b88d46`, branch `feature/unified-guestbook`; only this new change was untracked at implementation entry. Work proceeds in the shared checkout; no user work was overwritten and no production operation is included.
- Runtime: repository-private `output/guestbook-runtime/node-v22.12.0-darwin-arm64/bin/node`, Node22.12.0 / ABI127. No global runtime replacement or native dependency rebuild was necessary.
- Fresh `npm run check`: exit0. Fresh `npm test`: 43 files / 432 tests passed, exit0; log `output/performance/20261110/client-refactor/baseline-tests.log`. Earlier Node27 ABI failures are retained in conversation and are not product regression failures.
- Active overlaps remain unchanged: guestbook27/28, reading/editorial46/51, discovery/admin/publishing48/50, Azure27/29. This refactor does not complete their live Turnstile, real SAS, original reading/accessibility or production evidence obligations.
- Frozen product source is `baseline-source.tar` (git archive of the revision), with source configuration, lockfile and `pre-refactor.patch` alongside it. Content is the36-article/11-photo public snapshot copied to `content/`.
- Current preview build completed and was frozen under `output/performance/20261110/client-refactor/baseline-build/`. SHA-256/size inventory is `baseline-fingerprint.json`. Optional build-stats instrumentation produced byte-identical output across every frozen file, not a different baseline product.
- Emitted entry inventory: initial JS265,654 raw /89,826 gzip bytes including inline code, CSS51,723 raw /10,873 gzip; reachable asynchronous union JS192,241 raw /64,093 gzip and CSS49,790 raw /12,634 gzip. Fixed gzip level9. `verifyRelease(dist)` exited0. These are build-size facts, not loading acceptance.

## Measurement development

- Budget tests observed RED with four assertion failures against empty implementations, then GREEN after implementing graph traversal, byte accounting and fail-closed sample comparisons.
- `npx vitest run tests/frontendBudgets.test.mjs tests/frontendOrigin.test.mjs`:5 tests passed. The loopback-origin test verifies real response bytes, immutable/no-store policies and isolated authentication reset.
- Initial stats run failed because Rspack omitted chunk IDs with `all:false`; inspecting its actual JSON established the cause. Enabling explicit `ids:true` restored graph traversal; no filename-based graph fallback was introduced.
- Preparation v1 was stopped after home because an archive selector did not exist. Preparation v2 corrected archive but was stopped at Lab for another pre-existing selector mismatch. Reports/logs are retained; neither is performance acceptance. Selectors were corrected from actual DOM source before the next preparation pass.
- The sole prepared-cover article is `202609.kailash`; its seven inline originals transfer approximately58.8MB. These bytes are retained in frozen fixtures. Preparation runs are unthrottled and cannot count as controlled baseline samples.

## Status

Only checked tasks in tasks.md have fresh evidence. Frontend modules have been migrated; final controlled performance acceptance remains pending.

## Verified implementation checkpoint — 2026-11-11

- Public route/layout/data/navigation modules and owner posts/photos/Lab/friends/components are extracted. State ownership and async boundaries are documented in ENGINEERING.md. Format-only changes remain independently reversible through `01-format-only.patch`; its isolated original-source stage passed types and all432 original tests.
- Final frozen candidate size comparison (`bound-candidate-inventory.json.comparison.json`) passes every dimension: initial JS265654→265322 raw /89826→89793 gzip; CSS51723→46805 /10873→9905. Async union JS192241→189644 /64093→63888; CSS49790→48045 /12634→11938. This does not establish timing acceptance.
- `visual-final/summary.json`:66 computed-style comparisons at1440/768/390 and CSS zoom1/2, zero differences, interactionPass=true, no fixture misses. Static body success/failure, one body, SPA/Back/Forward/native modified links, owner controlled editing/preview/draft retention/library/save/logout all passed. Native toolbar zoom remains distinct.
- Public, static, guestbook and ops groups passed in saved reports/logs. Ops had270 tests with22 explicit platform skips. Guestbook used the existing local Postman simulation, real isolated HTTP/SQLite and browser; simulation request events include dependency success, rejection,502 and timeout responses. This does not close other changes' live-production obligations.
- Experiments group is not accepted: original `qa-carriage` pointer-click on the first grouped map point is intercepted by adjacent 帕羊镇. The same failure reproduces on the immutable baseline (`experiments-baseline.log`); candidate trace additionally passed article load/retry/stale-response checks. No assertion was removed to claim success. Original missing media fixtures encountered in this diagnostic were acquired as original bytes during baseline preparation.
- Origin lifecycle RED: unfinished CONNECT test timed out under old closeAllConnections-only implementation. Tracking and destroying raw sockets before closing yields GREEN (2 tests), preserving failure reports instead of hanging cleanup.
- Review found inventory/run and external-media evidence insufficiently bound. Build-file and fixture-body/metadata SHA256 fingerprints now bind inventories and all rounds, with end-of-run revalidation required. Fingerprint tests observed RED then GREEN. Unthrottled preparation is explicitly rejected by controlled comparison. Declared round IDs and integer attempts are checked; round-validation test observed RED then GREEN.
- Review also found nonempty text insufficient for article readability and hidden body/image content could pass. Browser checks now require complete frozen text/structure plus actual body/content layout visibility. New helper tests cover hidden body, hidden image and incomplete parser output. `readiness-preflight` succeeds on both original/candidate with the complete58.8MB article; it remains preparation, not acceptance.
- Current targeted gate suite:5 files/13 tests pass (`gate-final-tests.log`). Formal controlled full matrix has not yet been accepted; all timing-dependent tasks stay unchecked.

- Final base group (`final-base.log`, report `base-1794408518034.json`): format/check pass and51 files/449 tests pass. `openspec validate refactor-client-module-boundaries --strict` passes; `git diff --check` passes.
- Formal `controlled-round0` started with the unchanged final measurement sources, five paired attempts per scenario/cache/profile. Environment records Node22.12.0, Chromium156.0.8078.4, full build and fixture SHA256. All final performance conclusions remain pending complete samples and comparison. No deployment or commit has occurred.

- Private `finish-measurement.mjs` waits for round0 to exit, runs the bound comparison, and executes both complete paired round1/round2 if the declared timing-repeat condition is raised. Each comparison and every original observation remains under the same private evidence root. It does not check OpenSpec tasks or claim acceptance automatically.
- The final requested independent review returned concrete findings above, then its agent hit an external usage limit before completing the full review. Those identified findings were addressed and locally verified; a complete final independent review is still outstanding.


## Completion pass — 2026-11-11 late evening

- Stopped partial controlled-round0 and its supervisor before running remaining functional QA. Original observations are retained with stopped-before-functional-completion.json; they cannot serve final acceptance because the subsequently strengthened image harness requires both builds to be remeasured.
- Independent final refactor review found no confirmed new business/state/async-boundary Critical/Important; its image-gate Important is fixed and statically re-reviewed as closed. Gallery/Lab expected images require actual layout; current radio photo independently waits for visible+decode and final integrity rechecks existence/layout/decode, closing the error-removes-img race. Targeted image helper tests pass.
- gap-interactions-session/summary.json has interactionPass=true and no fixture misses: added archive search/query Back state, photo open/close, invalid Lab address, standalone game native document navigation, dirty-draft cancel/accept and selection, and owner session expiry. Existing preview race tests and draft/Tab/map/publish/logout checks remain.
- All13 experiment scripts passed independently with original-byte fixture acquisition (remaining-qa-prepared.log / remaining-qa-results.json). Corrected old harness assumptions without dropping pointer/focus/recovery assertions: hit-test a visible dot-owned pixel rather than overlapped button center; focused map tooltip Escape before map-close Escape; recovery asserts complete actual17 map point identities instead of obsolete hardcoded10.
- Final static group exposed real existing same-instance concurrent publication persistence rename collision; captured completion-static.log. Design/spec/tasks8.1 were updated before server implementation. Concurrent24 writes RED then GREEN; snapshots now serialize with atomic rename, per-caller errors and recoverable queue. Added distinct final snapshot and injected rename-failure recovery assertions.12 publish tests pass; independent server review found no Critical/Important.
- completion-static-fixed.log: static build, verified publish/rollback and induced failure preserving active release pass. completion-preview-fixed.log: lossless36-article preview pass. verifyRelease(dist) passes. Fresh every-file fingerprint of dist equals frozen candidate exactly (no differences);96 data/media files equal immutable baseline.
- verified-base.log: format/check and51 files/452 tests pass. Strict OpenSpec validation passes. Resource docs updated; other changes' live SAS/Turnstile/production and native toolbar zoom obligations remain distinct.
- Final read-only replay of full experiment group and final complete controlled performance matrix remain pending; performance tasks are not checked from preparation runs.

- Source-status fixture test observed RED (real upstream404 incorrectly became502), then GREEN: both404 status and exact body now freeze/replay, while missing capture still fails. Browser-only account/update/autofill/OHTTP endpoints are separately recorded204; arbitrary host/media paths remain gated (unit test checks this). Real source failures are never rewritten as successful images. Final base:51 files/453 tests pass (`last-base.log`).
- Independent follow-up review explicitly closed radio's late onError/removal bypass after its own decode plus final layout/decode check. Independent server review approved ordered snapshot persistence; supplemental tests now cover24 distinct snapshots and injected rename failure followed by recovery.
- Phase artifacts:01-format-only.patch and02-structure-and-verification.patch. Structural patch passed `git apply --reverse --check` against this workspace; final document edits require regenerating it at delivery.

- Actual missing-sample investigation distinguished redacted diagnostic URLs from canonical signed image URLs: the signed URLs were recovered only from frozen payload HTML, retaining their exact query in the private cache key. Failed unsigned diagnostic downloads are not used as replacements for signed images. Additional original article media successfully captured with200 and matching response bytes; six20MB-class canonical original photo files are being captured through ordinary verified TLS. No thumbnail substitution or product/content mutation is involved.
- Explicit prerequisite probe (`prerequisite-not-run.log`) exits2 with NOT RUN when both QA_BASE_URL and QA_FROZEN_BUILD are absent; no browser starts. Known failed wrapper reports and all earlier preparation attempts remain preserved.


## Final candidate v2

- Corrected the remaining owner-style boundary: all.guest-admin rules moved unchanged into guestbook/guestbook-admin.css, imported first by admin.css. The public stylesheet exclusion test observed RED then GREEN; existing real hover/focus/disabled checks still pass. Independent CSS review found no Critical/Important and confirmed retained shared public guestbook styles and cascade order.
- New immutable candidate-build-v2 is the final candidate; older candidate-build remains historical. owner-css-inventory.json/comparison passes all gates: initial JS265322 raw/89794 gzip, CSS45369/9689; async JS189644/63888, CSS49481/12160. Baseline remains265654/89826,51723/10873,192241/64093,49790/12634 respectively.
- visual-final-v2/summary.json: full66 cases, zero differences, all expanded interactions pass, no fixture misses. final-v2-base.log:52 files/454 tests and format/check pass. final-v2-static.log: static build and real isolated publish/rollback/failure preservation pass. final-v2-preview.log: lossless36-article build pass; verifyRelease(dist) and strict OpenSpec validation pass. v2-fidelity.json confirms every dist file exactly matches frozen candidate-v2 and all96 content/media files match baseline.
- Real-original acquisition retains partial bytes for conditional HTTP range resume with source ETag and complete Content-Length checks when a slow20MB-class source exceeds a preparation attempt deadline. These are private preparation attempts, not accepted controlled timing samples. Source response queries stay private; no shortened/redacted URL or thumbnail replaces an original.


## Final candidate v4 and functional acceptance

- v3 pruned69 selector branches referencing24 proven-unused legacy public classes. The scan covered src/scripts TS/TSX, every frozen HTML file, all article payload and Lab body HTML; mixed live selector branches remain. unused-public-selectors.json records the exact scope. Independent review found no Critical/Important. visual-final-v3/summary.json passes66 style cases and expanded interactions with zero differences/misses.
- v4 removes only head-metadata separator whitespace in routeDocuments.ts. No metadata value, initial-route script or article/body markup changes. All pre-existing tests retained. v4-dom-equivalence.json proves every non-HTML file matches v3 and head DOM/body are equivalent; all route HTML gzip6 sizes are <=baseline. This fixes a real warm HTML1-byte increase caused by different asset hashes without changing compressor settings.
- Actual admin diagnostic settled transfer before cleanup: baseline240597B/candidate241168B cold,669/670 warm (failure). Final v4:240597/240580 cold,669/661 warm (pass). Timing in these preparation observations is not acceptance.
- Final v4 sizes: initial JS265322 raw/89794 gzip, CSS42340/9102; async JS189644/63888, CSS49481/12160. All baseline-relative and initial270000B gates pass (final-v4-inventory.json.comparison.json).
- final-v4-base.log:52 files/454 tests and format/check pass. final-v4-static.log: verified isolated publish/rollback and induced failure preserving active release pass. final-v4-preview.log: lossless36-article build pass. All original full media URLs captured as real bytes; slow-source partial transfers resumed conditionally with ETag and complete length checks. No partial capture is an accepted fixture.
- experiments-1794411599767.json: all13 scripts pass, fixtureMisses=[], browser-process account/update/autofill endpoints separately recorded. This is read-only replay with final v4, not preparation. All functional/visual/recovery checks are accepted; native toolbar zoom and unrelated production/credential obligations remain outside this local refactor acceptance.
- run-final-performance.mjs now runs the entire final-controlled-v4-round0 matrix with five paired samples, then both complete prescribed repeats if needed. It does not mark tasks automatically. All earlier partial/preparation/failed measurements remain retained and separate. Final timing/transfer acceptance remains pending.

## Passive observer correction before acceptance

- Independent review identified differential main-thread work from document-wide readiness observation. Existing early data does not establish this caused any measured regression, and no regression was waived. The first final-controlled-v4-round0 was stopped and retained with stopped-harness-review.json, including completed samples and explicit unavailability of the interrupted observation's settled report.
- A real browser test observed RED: parsing expected image markup in a detached div caused1 unsolicited image request where0 were expected. Inert template parsing resolves it (GREEN). The checker caches its expected signature, traverses the live DOM without clone/mutation, and ignores only generated copy-button text as before.
- New observer tests observed RED then GREEN for relevant mutation selection, static-to-enhanced markers, stylesheet visibility updates, and removal of a containing stylesheet node. Non-article contexts install no observer; both markers disconnect it. No debounce/frame delay or threshold was introduced. Independent re-review closed the stylesheet-removal Important.
- inert-observer-preflight verifies the original/candidate long and58.8MB covered articles plus Lab page successfully. It is preparation only. final-observer-base.log:53 files/459 tests and format/check pass. Product build remains immutable v4; the revised measurement hash includes articleReadinessObserver.mjs.
- Final acceptance collection is now controlled-v4-h2-round0 with run-v4-h2-performance.mjs, followed by both full prescribed paired repeats if needed. Earlier stopped/preparation runs are never mixed into this comparison.

## User-directed frontend loading scope — 2026-11-12

User explicitly said「不用测这种，主要测前端加载速度」. The full-original-media H2 collection was stopped and retained with stopped-user-scope.json. Design/spec/tasks/resources now define eight representative frontend entrances (320 paired desktop/mobile cold/warm observations per round), not duplicate article/unchanged experiment media benchmarks. Readiness remains under150ms RTT/200000B/s/4x CPU; code/data/font transfers use frontend completion+500ms quiet, not original-photo completion. Other excluded observed bytes remain separate and are not claimed as code savings.

Frontend classification tests observed RED then GREEN, including a pending59MB image not holding the frontend quiet boundary and a pending stylesheet still doing so. The new scope has independent read-only review with no Important; the non-media exclusion field was named excludedObservedBytes for accuracy. Complete page/image/scene functional evidence remains unchanged. Required first-screen images still decode; Home also retains its existing small-thumbnail visual guard after the readiness timestamp. The first controlled pilot correctly rejected collection before those thumbnails completed; pilot2 passes without restoring any article-original wait.

frontend-core-preflight.log passes all64 diagnostic observations; owner data-row readiness additionally passes. frontend-final-base.log reports54 files/460 tests and format/check passing; strict OpenSpec validation passes. Product remains immutable candidate-build-v4. Same-v4 completed old Home full-page samples separately pass600000B (baseline389557, candidate387733 maximum over5 cold samples each), recorded in legacy-home-absolute-evidence.json. New frontend-focused comparison does not substitute partial media observations for that evidence.

Formal frontend-focused collection starts in frontend-core-round0, with the same five paired attempts and predeclared repeat rules. Earlier scope/harness datasets are never combined. Final performance acceptance remains pending.


### Frontend-only analysis correction (2026-11-12)

Independent review found two analysis defects after the user narrowed the workload: partial received `criticalBytes` at differing readiness timestamps is diagnostic, not complete dependency size; the historic absolute CLS0.1 gate belongs to home/carriage and must not be expanded to every article. Design/spec/resources were corrected before comparator implementation. Existing affected article CLS1 is baseline=candidate debt, still subject to relative non-regression, not claimed fixed. Complete frontend quiet-boundary response bytes, emitted raw/gzip, exact loading medians and prescribed paired repeats remain strict independent gates. New RED/GREEN coverage is required for both corrected boundaries. Capture source is intentionally unchanged during all rounds; final analysis revision/hash must be recorded separately from the frozen capture hash. Original comparison reports remain retained.

At this checkpoint full rounds0 and1 contain640 observations with zero failed samples; the round1 intermediate comparator rejects the intentional incomplete round set [0,1], so its32 violations are not32 new product failures. Round2 completes the predeclared [0,1,2] set. No pending task is marked passed from interim data.


## Final frontend-only result — 2026-11-12

- All three predeclared paired rounds completed:960 observations, zero failed/incomplete samples. The same frozen builds/content/environment/capture hash apply throughout. `frontend-core-comparison-corrected.json`: environmentPass=true, buildPass=true, size.pass=true, loading.pass=false, overall pass=false. `needsRepeat=false` means required repeats are complete, not acceptance. Complete frontend transfer has zero matched increases across all480 pairs. All original comparison reports remain retained; `frontend-analysis-provenance.json` separately binds capture hash, final analyzer/spec hashes and every raw input.
- Strict timing acceptance FAILS:21 median violations and14 repeatable tail violations. Covered article ready median desktop2960.5→2992.3ms and mobile3344.9→3376.7ms; corresponding handoff2904.9→2933.3ms and3017.3→3046.2ms. Home desktop ready1493.6→1496.9ms. Other positive median differences range0.2–15.1ms. No tolerance or fastest-run selection was introduced; these are unresolved or confirmed timing regressions, not waived noise. Request records locate the article difference before React download completion, but do not yet establish a product-level root cause.
- New analysis-boundary tests observed RED (2 expected assertion failures) then GREEN (9 tests). Final qa:base (`frontend-final-verified-base.log`, report base-1794417348921.json): format/check pass,54 files/462 tests pass.
- Final audit found unanchored prettier ignore `public/` also excluded handwritten src/client/public. The actual Prettier API first returned ignored=true and failed the expected-false assertion; root-anchored exclusions now include those files while public/generated/ops stay ignored. Formatting four extracted public files then rebuilding the full lossless preview produced all160 files byte-identical to frozenV4 (`frontend-format-v4-equivalence.json`). Thus capture remains bound to the exact current product output. Independent review found no new Critical/Important in gate correction or formatting fix.
- Tasks3.2,3.4,4.1,4.4,7.3,7.4 stay unchecked because loading-time acceptance has not passed; functional migration, visual checks, code size and complete frontend transfer do not substitute for that gate. This is a failed performance acceptance checkpoint, not completed refactoring delivery. No further broad rerun is justified without a diagnosed product change. No commit, deployment, archive or production/credential operation occurred.

## 2026-11-19 验收复核

- 复核 `frontend-analysis-provenance.json` 中 12 个原始输入和 4 个分析文件的 SHA-256，均一致。三轮各有 32 个桌面／移动、冷／热组合，每个组合每组 5 个样本，共 960 条记录。`output/performance/20261110/client-refactor/frontend-acceptance-audit-20261119.json` 汇总各组关键时刻部分传输、静默边界完整传输、就绪时间和 CLS 的中位数、最大值、逐轮最大值，以及失败、完整性、包大小与原始判定。以 Node 22.12.0 重跑 `scripts/compare-frontend.mjs`，退出码为 1，结果与 `frontend-core-comparison-corrected.json` 逐字节一致。7.3 的测量与交付已完成，7.4 的时序门槛仍未通过，3.2、3.4、4.1 和 4.4 保持开放。
- 冷启动封面文章的同一 React 文件在桌面和手机分别晚约 23.1 ms、23.0 ms 下载完成，两组请求起点均相差不到 0.4 ms。未改动的封面也约晚 22 ms 完成。文章 JSON 随后晚 30.6 ms、25.6 ms 发起，HTML 静态正文反而早约 43.5 ms、46.6 ms 可读。主要冷启动差异出现在文章 JSON 请求和应用增强之前。已有日志未采集请求优先级和主线程耗时，仍缺造成差异的证据。桌面后台冷启动的 React 文件反而早约 7.6 ms 完成，随后会话请求晚约 7.0 ms 发起，两处应分别定位。

## 2026-11-20 封面文章加载诊断

使用原冻结基线和候选 v4、同一回环代理和资源固定数据，以及 Chromium 156.0.8078.4、390×844／DPR 3、150 ms RTT、200000 B/s 下载速率和 4× CPU 限速。只测封面文章的手机冷启动，分别交错运行 4 对完整页面和 4 对用 CDP 阻止七张正文原图的诊断组。记录首次和后续请求优先级、CDP 完成时间、静态正文与增强交接标记。原始诊断位于 `output/performance/20261110/client-refactor/covered-priority-diagnostic-20261120.json`，SHA-256 为 `3723c6ee985f4a13e338037d7b59795dd4d167e7399f4c263cbec2c503341166`。

| 中位数，基线 → 候选 | 完整页面 | 阻止正文原图 |
| --- | ---: | ---: |
| React 下载完成 | 2582.2 → 2606.1 ms | 1112.0 → 1104.8 ms |
| 封面下载完成 | 2269.0 → 2290.3 ms | 1067.2 → 1060.2 ms |
| React 完成至 JSON 请求发起 | 85.3 → 73.3 ms | 52.9 → 72.9 ms |
| 增强正文交接 | 3055.8 → 3062.7 ms | 1374.2 → 1388.7 ms |

完整组的四对 React 下载分别晚 20.5 至 61.7 ms，阻止原图后四对均早 1.5 至 14.6 ms。两构建观察到的 React、入口脚本、CSS、封面和 JSON 优先级一致，完整组正文原图初始优先级及提升次数也一致。结果支持正文原图请求争用限速链路会影响两构建的 React 与封面相对下载时间；后续 JSON 发起和增强交接还有独立差异。任务与脚本累计耗时无法定位这段调度时间。诊断未运行其他入口和复测轮次，阻止正文原图的结果仅用于定位，当前性能门槛及任务状态沿用 11 月 19 日复核。

### 正文原图延迟加载原型

复制冻结候选 v4，160 个构建文件中只改封面文章的静态 HTML 和对应 JSON。保留封面与第一张正文原图的加载方式，为之后六张照片在两份正文中加入 `loading="lazy"` 和取自固定原图的宽高，沿用全部原图 URL。用上节相同 Chromium、手机冷启动和限速参数交错运行四对，比较原候选与复制后的原型。

| 中位数，原候选 → 原型 | 结果 |
| --- | ---: |
| React 下载完成 | 2607.5 → 1601.7 ms |
| 封面下载完成 | 2287.3 → 1462.7 ms |
| 静态正文可读 | 686.0 → 637.7 ms |
| 增强正文交接 | 3061.8 → 1910.7 ms |

四对增强交接均提前 1125.8 至 1175.2 ms，交接时正文原图请求每次由七个变为两个，封面全部可见且解码成功。独立验证 390×844 和 1440×900 下六张延迟照片均在首屏之外，关闭 JS 的直达正文和站内导航的增强正文保留相同的七张照片 URL、加载属性和尺寸。手机滚动至最后一张照片后可解码和打开查看弹层。原始指标与导航检查存于 `output/performance/20261110/client-refactor/lazy-original-prototype-20261120.json` 和 `lazy-original-navigation-check-20261120.json`。

原型支持在同一篇文章的发布环节准备尺寸并延迟首屏外原图。要将其用于其他文章，还需判断首屏范围、核对尺寸缺失与外部图片更新，并在静态 HTML 与客户端负载共用该规则。此次只测单条路线的冷启动，尚未更新运行代码或正式性能矩阵，原有验收判定保持有效。

## 2026-11-20 后续实现与冻结基线复核

- 正式候选保留封面和首张正文图的优先级，只在预渲染 HTML 里降低之后图片的请求优先级。图片 URL、尺寸、正文 JSON 和站内导航保持原样，构建无需读取图片尺寸或添加远程请求。发布校验接受旧版原样正文和仅加该提示的新正文，改写图片 URL 的候选仍被拒绝。单篇冻结文章在四对手机冷启动中，静态可读中位数从 683.0 降至 636.0 ms，正文接管从 3046.8 降至 2942.2 ms，全部样本封面均已解码。记录位于 `output/performance/20261110/client-refactor/static-priority-prototype-20261120.json`。同时给启动脚本和正文请求提权、或移除旧内联路由脚本的原型均拖慢静态可读，未纳入候选。
- 后台浏览器回归先复现文章列表等待关于和发布状态请求的问题。拆开后文章列表随 `/api/posts` 独立可用，即使关于接口返回 503 仍保留列表和错误提示。登录、会话失效、草稿、地图、摄影与发布交互继续通过。证据在 `output/performance/20261110/client-refactor/admin-readiness-20261120/`。
- 当前源码用历史公开数据和媒体在独立目录重建。两构建的冻结内容 SHA-256 均为 `e5170587b6162cdf415545bd369c0595905f97f726f3dd13d2cb4738ece287cd`，候选通过 `verifyRelease`，初始 JS 为 264,869 字节。原比较器仍失败：初始 JS gzip 89,826 → 90,045 字节，异步 JS raw 192,241 → 521,479、gzip 64,093 → 140,615 字节，异步 CSS raw 49,790 → 55,893、gzip 12,634 → 14,140 字节。Caeloris 后加的轨迹导入解析器是其中最大的新增依赖。清单和完整比较为 `current-frozen-first-inventory.json` 和对应 `.comparison.json`。冻结基线和门槛仍按原规格，以上数据未用于勾选剩余任务。
- 使用现有采集器对旧基线和当前候选运行两对封面文章手机冷／热观测。所有正文完整性和首屏图片检查通过，当前候选热重载接管仍慢、完整前端传输仍增加（9299 → 9374 字节）。再将阅读组件与正文请求并行的局部候选做三对诊断，冷启动接管每对慢约 13.5–17.1 ms，完整传输每对多 5 字节。并行改动已撤回。报告在 `current-covered-diag-20261120/` 和 `reading-parallel-diag-20261120/`，两次均为诊断样本。
- 首页和文章不显示归档侧栏时不计算侧栏标签数，归档只在筛选面板展开时生成标签选项。新增回归验证页面直达、过滤与大小写规则，基础检查通过 64 个文件 541 项测试。隔离静态构建通过预览发布、切回及失败保持当前版本。
- 用 `14b8010`、该版本锁文件和历史冻结数据重现了 v4 候选全部 160 个文件的原字节。最终当前候选也使用各自锁定依赖安装并通过产物验证，冻结内容哈希相同。正式比较仍拒绝 5 项体积门槛，其中初始 JS gzip 为 89,826 → 90,054 字节，异步 JS gzip 为 64,093 → 140,634 字节，完整结果在 `current-frozen-pinned-inventory.json.comparison.json`。未用完整时序矩阵重复验证已经失败的包体候选。

## 2026-11-20 当前功能范围的性能验收

- 按站主确认，验收改用包含 Caeloris 的同功能优化前构建。对照与候选均用 Node 22.12.0 和同一锁文件，96 份冻结内容和媒体逐字节一致。记录见 `current-stock-pinned-provenance.json` 和两份固定清单。初始 JS raw 264,873 → 264,884 字节，异步 JS raw 521,393 → 521,481、gzip 140,609 → 140,634 字节，异步 CSS raw/gzip 55,893/14,140 字节持平。当前包体门槛通过。
- Caeloris 通用、FIT、KMZ、混合批次解析依赖分别为 20,005/8,948、315,582/70,062、52,143/21,304 和 347,720/82,418 raw/gzip 字节，均低于专用上限。隔离浏览器测试确认首页、登录后台、打开 Caeloris 和选择文件均没有请求解析依赖。提交无效文件时才按格式加载，未尝试写入接口。依赖与浏览器证据在 `caeloris-parser-20261120/`。
- 采集器已适配当前杂物间卡片及摄影图注、ID、缩略图来源，对照和候选用同一逻辑。首轮桌面摄影暖加载的 516–520 ms 与 998–1000 ms 两个测量簇相差约 480 ms，双方的摄影脚本字节相同、均从缓存命中。检查工具实现发现可见性定位默认逐步退避至 500 ms。保留首轮部分样本于 `current-budget-round0-20261120/`，将路由可见性采样改为逐帧检测相同元素、相同可见性和尺寸，并按原矩阵重跑两臂。未改变数据完整性、首次图片解码和完整传输边界。
- 正式逐帧矩阵在 `current-budget-raf-round0-20261120/`。8 类入口、桌面与手机、冷暖各 5 对，共 320 条完整观测。比较器的环境、构建指纹、体积、完整传输、时序及绝对预算全部通过，零违规，无需复测。完整前端传输最大匹配增量 34 字节，桌面首页五份全部响应结束、最大 388,229 字节，首页 CLS 均为 0。首页冷启动 LCP 桌面 1,444 ms、手机 2,964 ms，两者与同功能对照一致。手机文章就绪 3,385 → 3,269 ms，桌面后台工作区冷就绪 2,118 → 2,002 ms。汇总为 `current-budget-20261120-comparison.json`，原始样本和历史结果保留。
- 结束后用修正的本地接口桩重跑 Caeloris GPX、FIT、KMZ 按需网络检查，三类均通过，解析失败可见且未发起写请求。最终格式、类型、64 文件 543 项测试通过。任务 3.2、3.4、4.1、4.4 与 7.4 的功能证据沿用前述当前构建交互和独立测试，并结合本轮相应入口的时序、传输及包体结果完成验收。

## 2026-11-20 生产上线

经站主确认，验收范围内的五个源文件已上线到 `20261120-refactor-followup-7d914de-dirty`。生产 37 篇文章的负载和公开清单与前版一致，首屏 JS 268,927 字节，通过上线预算。线上验证保留全站 HTTP 404、杂物间详情和后台入口。前一版 `20261120-063126` 已验证可回滚，六条账本记录和既有发布目录均保留。正式时序报告仍为受控快照的 320 项测量。 [上线与回滚](../../../../resources/DEPLOY_2026-11-20_REFACTOR_FOLLOWUP.md)
