# QA Notes

## Original-photo EXIF

Current implementation persists EXIF server-side; the previous client-reading evidence remains historical. With Node22.12 run `npx vitest run tests/photoExifService.test.ts tests/photoExif.test.ts tests/validation.test.ts`, then full type/test/format checks. Tests exercise disk reuse across instances (including valid-empty results), changed source/explicit refresh/local replacement, corruption recovery, truncated-parser-error and network retries, redirect/MIME/SAS limits, path/symlink containment, bounded prefix/deadline and two-reader concurrency. Public EXIF is optional text up to512characters, produced from only the five approved fields.

Build a full-content preview (`PUBLIC_BASE_URL=https://plusplus7.com npm run build:public-preview -- output/carriage/public-snapshot`), then `node scripts/qa-photo-exif.mjs`. Original image display is supplied as a controlled JPEG and all original-image Fetch requests are blocked. The real built UI must display published EXIF before/after reload, reopen and photo switching with zero metadata Fetch requests and no additional parser chunks. It also verifies async gallery loading, chunk failure/reload recovery, four desktop/mobile/text-size captures and caption overflow. Inspect `output/photo-exif-persisted/result.json` and `{caption-1440,caption-390}-{1,2}.png`. Image fixtures do not claim real full-original decode or native browser-toolbar zoom.

After a separate deployment, `node scripts/qa-photo-exif-live.mjs` checks the actual public manifest/UI with no injected parser, no original-request proxy and no EXIF fetch. It deliberately fails if persistent EXIF has not yet been published. Full-content and release checks retain the existing270000-byte initial-JS gate. Preserve private server caches and document any originals that could not be backfilled. Cache paths, explicit refresh and migration: [PHOTO_EXIF.md](PHOTO_EXIF.md).

## Homepage experimental icon links

Run `npx vitest run tests/homeExperimentLinks.test.ts tests/discovery.test.ts`, then the full type/test/format checks on Node 22.12. Build the full-content preview and run `node scripts/qa-home-experiment-links.mjs` against the existing loopback preview (`QA_BASE_URL` overrides the default `http://127.0.0.1:4177`). Inspect `output/home-experiment-links/{navigation,reduced-motion}-{1440,390}.png` and `result.json`. The browser checks archive/icon link order, accessible focus labels, 44px targets, actual carriage/radio motion, offscreen pause, reduced motion, no early room-art requests, keyboard navigation and Back. Document-hidden gating uses a controlled `document.hidden`/visibilitychange event, not an OS background-tab claim. The component imports no experiment implementation or art. Verify release budgets before delivery.

## Blog subscription feed

Use Node 22.12 (matching the installed SQLite native ABI) and run `npx vitest run tests/atomFeed.test.ts tests/feedDiscovery.test.ts tests/publicSnapshot.test.ts tests/discovery.test.ts tests/articleCover.test.ts`, `npm run check`, and `npm test`. Feed fixtures use bundled Chromium's real XML parser; they check author/link metadata, XML escaping and forbidden characters, empty archives, stable IDs, order, summary fallback, draft exclusion and withdrawal.

For full-content acceptance, run `PUBLIC_BASE_URL=https://plusplus7.com npm run build:public-preview -- <public-snapshot-directory>` then `node scripts/qa-feed-subscription.mjs`. The browser QA starts and closes its own loopback static server; it checks XML HTTP delivery, 36-article (or supplied snapshot) metadata, raw-HTML discovery, home/archive/article header and footer links at 1440/390px, footer placement after hosting credits without explanatory text, keyboard focus, 44px target height, no horizontal overflow, SPA discovery persistence and native XML navigation from both entries. Inspect all twelve `output/feed-subscription/{header,footer}-*.png` captures and `result.json`. Override `QA_FEED_BUILD` or `QA_SCREENSHOT_DIR` if needed. Run the existing release verifier and `npm run qa:preview-release` for local publish/rollback acceptance; the smoke command rebuilds fallback content and can change generated output, so preserve/restore the prior generated manifest and rebuild the full-content preview afterward. These checks do not establish live production delivery or external-reader interoperability.

## Owner traffic diagnostics

See [traffic diagnostics operations](TRAFFIC_DIAGNOSTICS.md) for the collection boundary, runtime budgets and production enablement gate. Run `npx vitest run tests/trafficDiagnostics.test.ts tests/trafficDiagnosticsApi.test.ts tests/trafficDiagnosticsView.test.ts` for the private snapshot, owner-only API and presentation contracts. With `npm run dev:frontend -- --port 4198` running, execute `node --import tsx scripts/qa-traffic-diagnostics.ts` (or set `QA_BASE_URL` to a dev/SPA preview).

The browser check uses explicit API fixtures for data states; it does not establish live collection or production resource enforcement. It verifies public bundle/data isolation, lazy private reads, full IPv6/IP ordering, escaped malicious paths, refresh/loading/retry, empty/missing/disabled/failed/stale states, mobile overflow and logout/session-expiry cleanup. Inspect `output/traffic-diagnostics/desktop.png` and `mobile.png`. Real authentication and bounded private filesystem reads are tested separately by the API tests; SRE must verify the real GoAccess binary and Linux cgroup limits before enabling a timer.

## Shared component Storybook

Run the standalone Storybook checks from the repository root with Node 24. Install from the independent Storybook lock.

```sh
npm --prefix .storybook ci --registry=https://registry.npmjs.org
npm --prefix .storybook exec -- playwright install chromium
npm run qa:storybook
```

The standalone lane uses `.storybook/` for its manifest, lock, browser tools and TypeScript. It compiles the app’s source primitives and theme styles with one React 19.2.5 runtime. The fixtures and checks run with only the Storybook dependency tree and a loopback static server. Linux Chromium hosts also need the browser’s system libraries. The tooling's two OXC WASI paths carry a Node 22.13 minimum on the 22.x line.

`npm run storybook` serves the catalog at `http://127.0.0.1:6006/`. Run `npm run build:storybook` and `npm run preview:storybook` to review the static build at the same URL. The direct story `owner-controls-textfield--owner` displays **TextField preview fixture** and exercises a development copy. [Shared control API](../DESIGN.md)

The provider-neutral `npm run qa:storybook` type-checks, builds and serves on an ephemeral loopback port, then verifies 11 stable story IDs at 1440, 390 and 320 CSS pixels in Chromium. It fails on missing or skipped cases, missing state scans, story load errors, assertion failures and axe violations. `output/storybook/checks/` records the matrix, summaries, raw axe attachments and browser version. Review the incomplete results against rendered conditions.

`STORYBOOK_QA_PROOF=axe npm run qa:storybook` removes the icon-only button’s accessible name and must fail with `button-name`. `STORYBOOK_QA_PROOF=runtime npm run qa:storybook` throws inside the iframe and must fail with a page error. Proof artifacts go into their own `output/storybook/proof-*/` directories.

Given a verified synthetic release and its Rspack graph, the standalone tooling can check the module graph, emitted assets and quiet Home and archive requests.

```sh
npm run qa:storybook:isolation:artifact -- /path/to/dist /path/to/app-graph.json
```

The app integration gate covers its own lifecycle installs, native/runtime smoke, release generation and server-side release verification. In an app-installed disposable export, build with tracked fallback content and the opt-in module graph. The build regenerates the tracked site-data manifest.

```sh
DOTENV_CONFIG_PATH=/dev/null GITHUB_OWNER= GITHUB_REPO= GITHUB_TOKEN= \
  FRONTEND_BUILD_STATS=output/storybook/isolation/app-graph.json npm run build:static
npm run qa:storybook:isolation
```

`output/storybook/isolation/result.json` records the isolation mode, production package count, emitted module and asset checks, and startup response hashes.

## Automated Checks

- `npm run check`
- `npm test`
- `npm run build:static`

Guestbook snapshot fault checks: `npx vitest run tests/guestbookBackup.test.ts tests/guestbookRuntime.test.ts` uses real SQLite and CLI child processes, kills a 16MiB backup at file creation, verifies three prior good snapshots survive and abandoned files are recovered, then checks backup/restore refusal while the shared kernel lock is held. Full Vitest excludes `output/` so copied deployment validation workspaces do not run as duplicate suites.

After a static build, confirm `dist/data/manifest.json` has `version: 2`, a validated `home` model, and no post `html`; every manifest slug has a matching payload and route document containing `data-prerendered-article`. Run `node --import tsx -e "import('./src/server/publish/publishService.ts').then(({verifyRelease}) => verifyRelease('./dist'))"` to check article bodies/headings, assets, public bundle isolation, responsive images, and performance budgets.

The accepted 2026-07-29 preview baseline and result are:

- Public business JS: 70.7 kB raw / 23.3 kB gzip before; 62.4 kB raw / 22.3 kB gzip after.
- Admin workspace: 24.0 kB raw / 6.8 kB gzip in an asynchronous chunk.
- React vendor JS: unchanged at 189.1 kB raw / 59.8 kB gzip.
- Home image: 616 kB single JPEG before; 40–44 kB at 480px in WebP/AVIF, with a 291 kB optimized JPEG fallback.

## Manual Checks

- Open `/blog` and confirm published posts are sorted newest first.
- Configure an article cover and confirm it appears on Home, Blog, and the article header at desktop/mobile sizes, including static route HTML. Verify a broken cover is removed without blocking reading; articles without a cover should not add empty placeholders.
- Open `/` and confirm recent writing, full-width photography, Lab, statistics, keyboard focus order, and any section-specific empty states.
- Search for a title/tag/body term, confirm the loading state and visible safe highlights, open a direct `?q=&tag=&year=&month=` URL, and confirm Back/Forward restores filters.
- Open an article and confirm its body loads, related/adjacent links work, and its raw route HTML contains metadata plus a readable sanitized body before JavaScript.
- On a long article, confirm desktop/mobile outline behavior, direct heading fragments, active section, progress, reduced motion, code and heading-link copying, focused-image Escape/focus restoration, and no document-level overflow from code/tables.
- Article outline regression: against the local preview, run `node scripts/qa-article-outline.mjs` (or set `QA_BASE_URL`). It checks viewport-centered text at 1440/1100px, a fixed left-edge outline, scroll collapse, edge hover/re-entry, keyboard navigation and heading focus, and the 390px mobile disclosure without horizontal overflow. Repeat with `QA_REDUCED_MOTION=no-preference` for animated transitions. Screenshots are saved under `output/article-outline/`. The outline no longer occupies a column in the article; keyboard focus keeps its controls visible.
- Open an unknown path and confirm a not-found page appears instead of the homepage.
- Confirm unpublished drafts do not appear in `/blog` or `/blog/:slug`.
- Open `/photos` and confirm photo date grouping and location labels.
- Open `/lab` and confirm external and internal panels navigate correctly.
- Open `/plusplus7_admin_portal`, sign in, save a draft, confirm Markdown previews live while editing, and trigger publish.
- In `/plusplus7_admin_portal`, confirm the header action returns to `/`, the post library can be hidden and shown, and the editor/preview columns remain usable on desktop and mobile-width layouts.
- In photo management, upload a photo larger than 20MB but smaller than 100MB, confirm no `413` occurs, and confirm original and thumbnail references are saved.
- In photo management, add a blob-scoped Azure SAS with `sr=b`, `sp=r`, and `spr=https`; confirm metadata keeps the exact URL, only the 800px WebP is written below `LOCAL_MEDIA_ROOT`, gallery/home use it, and the focused view requests the Azure original.
- Rotate only the SAS query for the same blob and confirm the photo ID and WebP are reused. Then replace the blob path and confirm the WebP is regenerated while the photo metadata fields remain stable.
- Delete an Azure-backed WebP and publish again; confirm the build restores it without persisting the original. Repeat with an expired/unreachable URL and confirm the error is redacted and the previously active release remains active.
- Confirm an expired, over-permissioned, account/container-scoped, redirected, or non-image Azure reference is rejected without displaying or logging `sig` or the complete query string.
- Break an Azure-backed thumbnail request in the browser and confirm cards try the original once, then show the stable unavailable state if that also fails; confirm no anonymous write API is called.
- In photo management, delete a photo metadata row and confirm the list persists after reload.
- In lab management, add external and internal items through the form, delete an item, and confirm the list persists after reload.
- Stop a build midway or force a missing `index.html` and confirm the previous release remains active.
- Trigger publish and confirm pending state polls to success/failure, bounded logs are visible, release history identifies the active version, and rollback switches only to a verified version.
- Confirm expired sessions return to sign-in, logout clears the session, failed logins are throttled, and cross-origin/CSRF-less mutations are rejected.
- Confirm public routes do not request the async admin chunk and the admin route shows loading/retry behavior before loading the owner workspace.

## Train carriage experiment

See [carriage behavior and assets](CARRIAGE_EXPERIMENT.md). Run `node scripts/qa-carriage.mjs` against `npm run dev:frontend` (or set `QA_BASE_URL`). Inspect the fixed scene at multiple desktop sizes, container hit alignment, lower bookshelf/reader containment, photo-wall scroll/enlargement/focus, cartridge destinations, grouped Mercator points and article/photo return, reduced motion and background pause. On phone-sized access verify guidance and its `/blog` link before scene loading. Ordinary home/blog/article/photos/Lab routes must not request the scene module or media.

- For lossless preview acceptance, run `npm run build:public-preview`, serve `dist`, then `node scripts/qa-carriage-content.mjs`. Assert source/preview HTML equality and inline image URLs/counts, and load real article images in both bookshelf and canonical routes without response mocks. Synthetic text-only interaction fixtures do not satisfy this check.

Carriage motion: run `node scripts/qa-carriage-motion.mjs` against the static preview on port 4100 (or set `QA_BASE_URL`). It samples open/closed eyes, tuft flex, repeated rail timing/settling, shared art/control movement, fixed header, reading/hidden pauses and reduced-motion open eyes. Inspect the three portrait captures for seams and a relaxed smile.

Carriage object/scenery acceptance: `node scripts/qa-carriage-scenery.mjs` verifies no permanent contour SVGs and samples hover/focus tags, keyboard/pointer actions, lake/snow/sea transitions, passing poles, paused/reduced motion and art-failure recovery. Inspect `output/carriage/scenery/` for clipping, absence of permanent contours and landscape seams. The existing broad QA script also checks ordinary-route asset isolation for both new scenery files.

The unmocked article-media check defaults to 60 seconds per image-load group; set `QA_MEDIA_TIMEOUT=180000` when verifying large original remote photographs over a slow connection. On failure it prints completion/dimension and network diagnostics with query credentials removed. This does not replace the exact HTML/source checks or successful decode requirement.


Content-curated carriage: run `node scripts/qa-carriage-curated.mjs` against port 4100 (or `QA_BASE_URL`). It verifies no four category hotspots, table/shelf/wall allocations, real photo decoding, exact article/photo targets, all older-post collections, select-close-reopen persistence, hover/focus, two widths and scene-manifest retry. Publication unit/integration tests verify that withdrawing photos removes generated display bytes/URLs and that curator excerpts never enter public scene output. Use `QA_PUBLIC_SNAPSHOT=<fresh snapshot>` for the lossless media check when verifying a new curation run.

Wall-map revision: `node scripts/qa-carriage-wall-map.mjs` verifies visible wall red pins, a fixture-only targetless trip with title/date, no fabricated content action, irregular photo positions/tilts, two desktop widths, HTTP503 retry and malformed HTTP200 JSON recovery. Captured final scenes are reloaded without the fixture, so they show only actual configured visits. Source trip validation/grouping tests also exercise private trips, invalid dates/coordinates/targets and metadata preservation.

Map registration and location tags: run `npx vitest run tests/carriageMapLayout.test.ts tests/carriageMapLabels.test.ts tests/carriageMapStore.test.ts`; the layout test launches real Chromium and compares actual visible-dot centers against the SVG at three widths and four layout zoom factors beside a long legend. With the tracked full public manifest, start `npm exec rsbuild dev -- --port 4101`, then run `node scripts/qa-carriage-map-registration.mjs` (or set `QA_BASE_URL`). It uses the app's bundled full manifest and intercepts only map/scene JSON from current config, checks four widths and 80/100/125/150% CSS layout zoom, tooltip bounds including a forced 182px map and scroll, wall/grouped place labels, pointer hover persistence, keyboard focus/Escape and unchanged selection. Review `output/carriage/map-registration/{hover,focus,narrow}.png`. A fallback-only bundle cannot validate the full configured photo map. This is local functional/layout acceptance; it does not claim native browser-toolbar zoom or production visual QA.

Fullscreen/material acceptance: `node scripts/qa-carriage-app.mjs` checks five viewport ratios, fixed app/artboard bounds, zero document wheel scrolling, internally scrolling long article/photos, physical return ticket and restored blog scrolling, contact-shadow presence and shared antique map. Inspect its viewport screenshots for tabletop perspective/contact, period ink/paper and tooltip visibility. Ordinary route loading/mobile guidance and map/content regressions remain required.

Owner travel-map acceptance: run `node scripts/qa-carriage-map-admin.mjs` against the built static preview for fixture-driven UI add/edit/delete, article/photo selection, save/reload, invalid coordinates, revision conflict and delayed-save input locking. The script supplies only the SPA document fallback that Python static serving lacks. Run `node --import tsx scripts/qa-carriage-map-live.ts` for isolated real owner login, CSRF-protected PUT, atomic persistence/new-instance reload and current published article/photo labels; it writes only a temporary map and removes it afterward. Store/API unit tests cover auth, CSRF, invalid data, revisions, unavailable/private filtering, corrupt storage and dotenv consistency. Source priority/backups are documented in CARRIAGE_EXPERIMENT.md. Scenery QA now checks a single unmirrored panorama, all pan phases/turnarounds and railway pole width in addition to existing motion tests.

Homepage carriage invitation: `node scripts/qa-home-carriage.mjs` verifies the real hero link, hover/focus hint, pan/reversal/blink frames, stable image position, no pole/sway/jolt layers, reduced-motion still fallback, hidden/offscreen pause, animation-asset failure fallback, keyboard activation/Back, phone guidance at destination and no full-room artwork/data on Home. Inspect window/eye masks against the original homepage illustration at desktop/mobile; do not reuse full-carriage coordinates. `verifyRelease` continues enforcing270kB initial JS; homepage motion and carriage entry are separate async chunks.

Homepage motion refinement: the home browser harness now measures at least18 rendered pixels of scenery displacement in the first2seconds at1440px viewport (accepted23.17px; previous0.48px). Sample24-second alternate half-cycle with-6-second initial phase at0/6/18/30seconds. Inspect the parchment/Songti/double-rule hover invitation and keep stationary interior/no poles/shake.

Homepage window registration: home QA tests source-coordinate glass/foreground landmarks (chin1210,362 and rail1100,536 outside mask; glass1222,420 /1215,195 /1220,260 inside). For any mask edit inspect2x native-size window/head crops at start/middle/turnaround for static old-scenery wedges, frame loss and clipped chin/tufts; whole-page screenshots alone are insufficient.

### Responsive article covers

Run `npx vitest run tests/coverImages.test.ts tests/articleCover.test.ts tests/validation.test.ts tests/publicSnapshot.test.ts` and `npm run check`. Both `npm run build:static` and `npm run build:public-preview` prepare presentation covers through the same helper; preview retains exact published article HTML and source/media references while adding presentation metadata. Do not run these builds concurrently: they share public output.

For browser verification, inspect home, archive and a covered article at desktop and 390px/high DPR. The visible cover must decode from `/generated/covers/`; its original source must make zero presentation requests, including initial static article HTML. Failed/missing presentation must stay omitted without fetching the original. Inspect every generated modern 960px candidate for <=120,000 bytes and the largest for <=250,000 bytes. Rebuild after withdrawing a covered post and confirm its metadata/files disappear unless another public post still references them. Private cache files may remain outside public output. Record the actual home transfer/cover selection in the controlled performance report; smaller derivatives alone do not establish the LCP gate.

Controlled loading measurements and budget gates: [LOADING_PERFORMANCE.md](LOADING_PERFORMANCE.md). Production HTTP/2/cache preflight, operator apply/rollback and read-only verification: [LOADING_SRE.md](LOADING_SRE.md).

Loading regression commands: `node scripts/qa-cover-layout.mjs`, `node scripts/qa-loading-lifecycle.mjs`, `node scripts/qa-loading-recovery.mjs`. Cover layout must retain16:9home and3photographs; the originalfullcover is not a presentationfallback. Opening tests cover no-intent isolation, boundedcriticalprefetch/deduplication, deferreddecoration, bothlake/interior networkfailure recovery, and heldmapdata refusingfullreadiness. Existing home/scenery tests now allowintent-onlypreloading and waitforrealdeferredlandscapes ratherthanexpectingallimagebytesupfront. Full `npm test` includes actualChromium observer cases locally; productionhostwithoutChromium must explicitly report thoseunavailable, with local andpublicbrowser acceptance providing the browser lane.

For actual public-network functional regressions, use `QA_BASE_URL=https://plusplus7.com QA_EXPECT_TIMEOUT_MS=90000 node scripts/qa-home-carriage.mjs` (and the loading lifecycle/recovery/policy, curated and wall-map scripts). Optionally set `QA_BROWSER_CHANNEL=chrome` for installed stable Chrome on the home/loading scripts and record the actual browser version. This explicit functional wait override keeps local defaults and controlled performance gates unchanged. Local5s expectations can expire while genuine public assets are still loading. Retain the failed attempts and diagnose request errors; a later successful rerun does not erase a public-network failure.

`qa-loading-recovery.mjs` also aborts a visible console image, verifies explicit artwork retry and retained content/exit, then restores all25objects without page reload. A separate generated-photo abort supplies the same genuine photo bytes at its thumbnail fallback, verifying that successful fallback clears failed readiness without needless user retry. These fixtures are browser interception only.

Reading-radio experimental route, test boundaries and local startup: [READING_RADIO.md](READING_RADIO.md). Against the built4177preview run `node scripts/qa-reading-radio.mjs` and `node scripts/qa-reading-radio-failures.mjs`; inspect `output/reading-radio/arrival.png`, `desktop.png`, `mobile.png`. The experiment must retain exact article/photo source data and keep its code/CSS out of normal homepage requests.

访问诊断离线地理扩展：`npx vitest run tests/trafficGeolocation.test.ts tests/trafficDiagnosticsApi.test.ts tests/trafficDiagnosticsView.test.ts` 验证旧快照兼容、同代白名单、地理计数守恒、匿名/过期 no-store 和三类展示。`python3 scripts/ops/test_traffic_geolocation.py` 与 `python3 scripts/ops/test_traffic_diagnostics.py` 验证同一 canonical 的完整联合统计、gzip/窗口/marker/过滤一致、LRU/地区与路径键数/SQLite页上限、无隐藏 SQL 排序 spill、损坏库启动降级、worker协议失败与旧快照保留；原 GoAccess 实测用 `GOACCESS_TEST_BINARY` 指向真实1.12。native及构建测试命令、固定库及 sanitizer/qemu 说明见 `scripts/ops/geoip/README.md`。

运行4198开发前端后执行 `node --import tsx scripts/qa-traffic-diagnostics.ts`，新增检查地区来源版本/日期、IP精度、路径 Top3/全站百分比完整分母、legacy/disabled/unavailable、390px完整长文本与内部方向键滚动、无外部IP查询及会话清空；查看 `output/traffic-diagnostics/geo-{desktop,mobile}.png`。这些是合成 fixture 的真实浏览器验收，不能替代实际 VPS cgroup 峰值、20秒分析阶段和生产页面/自然定时更新的证据。地理 OpenSpec 仍将 root 操作与生产验收单独保留为任务。

地理root交付可在本地运行 `python3 -m unittest discover -s scripts/ops -p 'test_traffic_geo_*.py'`，包含34核心事务/解包与6入口来源认证用例。严格缓存实验只能对容器私有新inode拷贝调用fsync/POSIX_FADV_DONTNEED并用mincore证实冷前0页、暖前全驻留；禁止全局drop_caches或驱逐共享/生产文件。原128MiB/CPU25%/20秒分析限制保持，双库复制预处理与分析阶段的FSIZE预算必须分别记录；不能把累计峰值拆报成各轮峰值。实际证据在OpenSpec `add-traffic-geolocation`，仍不能替代目标原unit的操作员试跑。

## Guestbook

See [GUESTBOOK.md](GUESTBOOK.md) for Node22/native ABI, tests, real API/SQLite browser harness and Postman simulation commands. Run `npm run qa:guestbook` against its isolated full-content build; screenshots/results use `output/guestbook/`. CAPTCHA UI/Siteverify stand-ins establish local caller behavior only; real token success/replay, hostname, phone/domestic network acceptance remain a separate gate. Kernel/ingress verification: [GUESTBOOK_OPERATIONS.md](GUESTBOOK_OPERATIONS.md).

## Refactor verification groups

Use the supported Node22 runtime. `npm run qa:base` checks formatting, types and unit tests; `npm run qa:static` builds static output and exercises isolated preview publish/rollback. Run static and public-preview builds sequentially because they share output. `npm run qa:ops` runs local Python tests; platform skips remain explicit and do not establish production behavior.

`npm run qa:public` and `npm run qa:experiments` require a ready full-content `QA_BASE_URL`. For private, reproducible replay set `QA_FROZEN_BUILD=<frozen-lossless-build>` and optionally `QA_FIXTURE_CACHE=<private-original-media-cache>`; the runner creates a loopback proxy and closes it afterward. Missing media fails the group. Existing script arguments/assertions remain applicable. A missing prerequisite exits2 with NOT RUN; a failed child stops the group and propagates failure. Reports are private under `output/qa-groups/`.

`GUESTBOOK_SIMULATION_URL=<local-turnstile-simulation> npm run qa:guestbook:all` requires full dist output and the existing `postman/simulations/guestbook` simulation documented in GUESTBOOK.md. It uses isolated real HTTP/SQLite state; it does not validate production credentials or live Turnstile.

`node scripts/qa-client-refactor.mjs --build=<candidate> --baseline=<baseline> --out=<new-private-directory>` compares computed styles at1440/768/390px and CSS layout zoom1/2, then exercises public navigation/static-body fallback and owner form/state interactions. Layout zoom is recorded separately from native browser-toolbar zoom.

For deterministic local browser replay, `QA_BROWSER_CHANNEL=chromium` explicitly selects the bundled Chromium even for legacy scripts whose default is Chrome. Defaults remain unchanged when the variable is absent. Overlapping map points are tested with an actual pointer hit on a visible target-owned pixel; focus tooltip dismissal and map close are separate Escape actions. Loading-recovery validates all identities from the actual frozen map instead of a historical fixed count.

## 公开作品浏览验收

使用仓库支持的 Node 版本，在仓库根目录运行以下浏览器检查。它们通过独立测试入口编译访客应用，使用本地固定数据和临时回环服务。

| 命令 | 观察项 |
| --- | --- |
| `node scripts/qa-photo-browsing.mjs` | 同名作品的深链与刷新、历史记录、键盘焦点、原图和缩略图失败、不同尺寸与作品数量 |
| `node scripts/qa-lab-browsing.mjs` | 电台与车厢入口顺序、键盘和修饰键、实验资源加载时机、普通项目导航、空状态、后台读取失败及重复标识保护 |
| `node scripts/qa-home-first-screen.mjs` | 390×844 首屏完整插画与指定标题、归档统计、长标题、大字号、空归档和桌面布局 |
| `node --import tsx scripts/qa-article-browsing.mjs` | 首页和文章列表预览、客户端导语去重、完整正文与页面描述、后退时的请求乱序、异步脚本失败与恢复 |

摄影和首页的尺寸与截图在 `output/archive-browsing/`。在完整静态预览上另行运行首页车窗、实验图标、EXIF 和文章目录的既有检查，并以 `verifyRelease` 核对当前公开内容下的首屏 JS 预算。
