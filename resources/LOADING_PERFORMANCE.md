# Controlled public loading benchmark

## Client refactor non-regression lane

Change contract: [client refactor design](../openspec/changes/archive/2026-11-20-refactor-client-module-boundaries/design.md). Preserve the pre-refactor baseline and its historical reports. After Caeloris was added, the owner approved comparing the final candidate with the same current feature set before the acceptance fixes. Freeze and record both builds, dependencies, content and media before measuring.

Use the same supported Node22 runtime for every command (the local private binary is `output/guestbook-runtime/node-v22.12.0-darwin-arm64/bin/node`; prepend its directory to PATH). To emit Rspack chunk IDs, children and entry assets without changing product output, set `FRONTEND_BUILD_STATS=<absolute private stats.json path>` while running the normal build. Stats must remain outside dist/public. The optional stats hook does not change output. The reviewed candidate additionally shares the duplicate Azure validator across async chunks; the baseline remains unchanged.

```sh
FRONTEND_BUILD_STATS="$PWD/output/performance/<date>/client-refactor/baseline-stats.json" npm run build:public-preview -- <frozen-public-snapshot>
node scripts/frontend-inventory.mjs <frozen-build> <stats.json> <inventory.json>
node scripts/profile-frontend.mjs --build=<frozen-build> --out=<new-private-run-dir> --prepare --samples=1
node scripts/profile-frontend.mjs --build=<baseline-build> --candidate=<candidate-build> --out=<new-paired-dir> --samples=5 --round=0
node scripts/compare-frontend.mjs --current-budget <baseline-inventory> <candidate-inventory> <new-paired-dir>/baseline <new-paired-dir>/candidate <comparison.json>
```

Preparation is unthrottled media acquisition and never acceptance. Runs refuse to overwrite existing attempts. The fixture cache defaults to `output/performance/20261107/private-fixtures`; use the same `--cache` for preparation and every comparison. Missing or changed fixture bytes fail; API data is an isolated local test workload without production credentials. `--paths`/`--profile`/`--samples=1` are diagnostics only: final comparison requires the fixed complete scenario matrix and rejects missing samples. Existing standalone loading benchmark gates are still run separately; this lane does not weaken them.

Inventory uses emitted entry closures and reachable asynchronous asset union, including vendor/shared modules, with raw and gzip(level9) JS/CSS counted separately. Inline executable scripts/styles are included; source maps and non-executable metadata are excluded. There is currently one bundler entry `index`; per-route dependencies are additionally exercised in browser measurements. Each asset is counted once per set; rename/split/move cannot hide growth. Raw initial JS still must be <=270,000 bytes.

Current refactor scope follows the user's2026-11-12 correction: frontend loading, not complete article-original downloads. The fixed representative matrix is home/archive/covered-article/photos/Lab/owner-login/editor/photos, each desktop/mobile cold and same-context frontend-ready warm reload, with5 paired attempts (320 observations per full round). Network/CPU remains150ms RTT,200000B/s down,93750B/s up and4x CPU. Readiness measures content/controls; Home LCP and article first-screen images require decoding. Other full-image/content/experiment checks retain their separate successful functional evidence.

`criticalBytes` and `settledBytes` now count HTML/JS/CSS/JSON/API/font response bodies only. `criticalBytes` is partial received progress at readiness and diagnostic only; strict transfer non-regression uses complete `settledBytes`, alongside independent emitted raw/gzip gates. Absolute CLS<=0.1 retains its original home/carriage scope; other routes retain relative CLS checks and existing defects are reported separately. After UI readiness, collection waits for those requests to finish and become quiet for500ms (15s bound), ignoring background media completion. `wholePageObservedBytes`/`excludedObservedBytes` are separate partial observations, never bundle savings. The applicable whole-home600kB budget also has five completed same-v4 full-page observations retained in `legacy-home-absolute-evidence.json`; no new full-original-media timing is claimed. Startup operation deadline is60s; absolute loading gates remain much lower. Both builds must use `collectionScope:frontend-loading-v1`, identical inputs and the same collection logic. Old all-media runs are retained and never mixed into the new comparison.


Initial graph/sample comparison tests: `npx vitest run tests/frontendBudgets.test.mjs tests/frontendOrigin.test.mjs`. With `--current-budget`, each initial/async JS or CSS comparison allows 2,048 extra raw bytes and 1,024 extra gzip bytes. Absolute async caps are JS 550,000 raw and 150,000 gzip bytes, CSS 60,000 raw and 16,000 gzip bytes. The aggregate includes the Caeloris parser. For its upload paths also verify no parser request before submission and check compressed and raw common, FIT, KMZ and mixed path sizes against the separate OpenSpec limits.

The current mode allows up to 1,024 extra complete frontend bytes in each pair. Timing ranges are the greater of 50 ms or 5% for each median and the greater of 100 ms or 10% for each paired per-round maximum. Cold median limits are 4,000 ms for covered articles, 3,500 ms for mobile home and 3,000 ms elsewhere; warm medians are capped at 1,500 ms. Existing absolute home and carriage limits continue to apply. Timing or CLS outside the allowed range requires two entire paired repeats (`--round=1`, then `--round=2`, alternating build order). Append their matched directories to the command and retain all attempts. The comparator still fails missing samples, content/integrity failures, and environment mismatches. Omit the flag to reproduce historical strict comparisons.

Implementation evidence and current task status live in the change directory. Reports, fixtures and source archives under output are not committed or deployed.

The loading change uses `scripts/profile-public-loading.mjs` against a production build, never a development server. The accepted pre-change build was copied intact from `dist/` to `output/performance/20261107/baseline-build/` before implementation on 2026-11-07. The build inventory SHA-256 is `63800348bdfdd56f1a41db9387c645a57db0b3363d15a16fa2b319d5a6e8bc64` (142 files). It contains the lossless public preview of 36 published articles, scene/map data, generated photos and original article bodies. The source snapshot remains `output/carriage/public-snapshot/`; performance fixtures must never be deployed as source content.

## Run

```sh
node scripts/profile-public-loading.mjs --build=output/performance/20261107/baseline-build --out=output/performance/20261107/baseline-controlled-final --prepare --samples=5
node scripts/profile-public-loading.mjs --build=dist --out=output/performance/20261107/candidate-controlled --prepare --samples=5
```

Use the same fixture directory for both commands (default `output/performance/20261107/private-fixtures`). Omit `--prepare` for a repeat run with frozen dependencies. `--samples=1` is a diagnostic smoke run and cannot establish five-sample acceptance. `--timeout=240000` is the per-navigation/readiness timeout, in milliseconds. `--origin=https://plusplus7.com` is the source for missing local `/media/` files.

Preparation loads home and direct room unthrottled through a dedicated loopback proxy. Missing remote originals and local production media are fetched once, saved privately under SHA-256 filenames, and replayed byte-for-byte during measurement. The original 21,780,071-byte article cover is retained, not blocked or replaced. The browser keeps original external URLs and can reuse its normal HTTP cache. A temporary self-signed certificate is accepted only by this isolated test browser for HTTPS interception. No production configuration changes occur. Node fetch retains normal TLS validation while capturing remote bodies.

Text responses use gzip with `Vary: Accept-Encoding`; binary artwork/photos retain original bytes. Hash-addressed static/generated assets and captured media use long-lived caching; documents/data revalidate. These policies hold fixed across baseline and candidate. They are controlled-origin assumptions, not evidence of production HTTP/2 or current production response headers. The fixture cache contains private binary bytes and a test key, is under ignored `output/`, and must not be committed or published. Saved metadata and reports remove URL query strings, user credentials, cookies, and data URL payloads. Capture failures are fatal to acceptance, never a reason to substitute a smaller response.

## Measurement

The recorded host environment is `output/performance/20261107/environment.json`: Apple M5 Pro, 18 logical CPUs, 48GiB RAM, Darwin25.6 arm64, Node27 alpha. Chromium's exact version is saved in `summary.json`. Each cold sample uses a new browser context at 1440×900, DPR1; CDP adds 150ms RTT, 200,000 bytes/s download, 93,750 bytes/s upload and 4× CPU slowdown. Samples execute sequentially to avoid competing throttled workloads. Each home and direct-room cold load is followed by a reload in the same context for warm-cache evidence. Direct room and SPA entry use separate cold contexts. Home never hovers or focuses the carriage link. SPA activation happens as soon as the actual link is visible, without waiting for homepage network idle or the large original cover; its in-page click listener establishes the activation timestamp.

CDP `Network.dataReceived.encodedDataLength` sums encoded response **body** bytes, excluding response headers, including cross-origin responses, SVG images and CSS backgrounds. For a completed noncached response whose data events report zero encoded bytes (observed for tiny gzip documents), the exact response `Content-Length` supplies the body count; the row identifies this fallback. Cached responses never use that fallback. Decoded bytes are reported separately. Cache-served responses can have zero transferred encoded bytes and are marked as cached. `build-fingerprint.json` pins every build file by relative path, bytes and SHA-256; fixture bodies are integrity-checked on replay. Every request records its initiator, start/end timestamps, status, encoding, protocol and failures. This avoids cross-origin Resource Timing zeros. Reports do not infer missing transfer bytes from an image's displayed dimensions.

SPA collection stops at full initial-room readiness; the unrelated baseline homepage cover may still be in flight and its partial transfer remains visible in that report. It is not a settled-home byte measurement. Home transfer collection continues through network idle, another one-second settling period, then network idle again. LCP uses `largest-contentful-paint`; CLS excludes shifts with recent input. Readiness is sampled every50ms. Room first-frame readiness requires the interior and first lake to load/decode and two animation frames to paint. Full room readiness requires the expected number of scene objects, a successful completed JSON response for `/data/carriage.json`, the exact raw wall-pin ID set from the frozen build's public map metadata, decoded initial artboard HTML/SVG images and CSS background images, then two paint frames. Later snow/sea/blink images are excluded from critical bytes; every other requested dependency discovered before full initial readiness counts, including bootstrap, scene/map data, props and real photographs. SPA timestamps subtract actual link activation because LCP is not a room-navigation marker after interaction.

## Gates and evidence

Five cold samples are mandatory for acceptance. Median home LCP ≤2,500ms; median direct and SPA first frame ≤3,500ms; median full direct-room readiness ≤12,000ms. Home settled encoded bodies ≤600,000 bytes, complete room critical bodies ≤1,800,000 bytes, CLS ≤0.1. `verifyRelease` separately retains the initial raw JS ≤270,000-byte gate. Selected 960px cover ≤120,000 bytes and largest modern cover ≤250,000 bytes require derivative/build and browser checks.

The script writes individual reports immediately and writes `summary.json` only after all requested samples complete. A failed threshold remains a failure; do not widen gates or describe the optimization as accepted from smaller files alone. A second complete invocation against the same snapshot/cache establishes repeatability; compare medians and byte totals, explaining Chrome/host-load variance. Public-origin measurements belong in separate reports with region/network recorded and must not be presented as controlled timing proof.

Check 390px/high-DPR visuals, no duplicate preload transfers, source fidelity, intent lifecycle, deferred failures, asset isolation and initial-JS release verification separately through the relevant browser/build QA scripts. The benchmark itself does not replace those functional checks.

## Baseline comparison notes

The earlier public read-only home capture contains13 entries:11 HTTP requests and2 inline data images. Its22,143,579-byte aggregate includes HTTP response headers. The controlled body-only total is22,141,067 bytes, including the complete21,780,071-byte original cover. The accepted local preview uses `index.21ede642.js` (78,336 raw /30,798 gzip body bytes); the earlier public capture used `index.ccbe6fb8.js` (30,692 wire bytes). The frozen baseline is the instructed accepted36-post local preview, rather than a claim that its application bundle is byte-identical to the separately captured production release. All baseline/candidate comparisons must use that same frozen content/media source and fixed loopback policy.

The complete five-sample controlled baseline is `output/performance/20261107/baseline-controlled-final/summary.json` (Chromium156.0.8078.4). It has no missing fixtures or failed requests and includes five cold home/direct/SPA samples plus five home/direct warm reloads. These are pre-optimization failures, not candidate acceptance:

| Metric | Baseline | Gate |
|---|---:|---:|
| Home encoded body bytes, every cold sample |22,141,067|600,000|
| Room complete critical bodies, every cold sample |2,019,428|1,800,000|
| Home LCP median |2,868ms|2,500ms|
| Direct room first-frame median |9,054ms|3,500ms|
| SPA activation-to-first-frame median |11,355ms|3,500ms|
| Direct full initial room median |14,704ms|12,000ms|
| Maximum CLS |0|0.1|

Every warm home transferred89,208 body bytes; every warm direct room transferred3,624 bytes. The initially linked JavaScript was267,387 raw bytes (78,336 application +189,051 React), below270,000. The4,870-byte homepage motion chunk is asynchronous. Full direct-room bytes including later decorative images were2,705,922 in every sample. Home cold LCP ranged2,848–2,880ms; direct first frame9,034–9,073ms; SPA first frame11,106–11,533ms. The SPA range reflects navigation/frame scheduling while the large home cover is still in flight; byte budgets are checked against the full settled home and complete critical direct-room set.

An exact-code repeat invocation used `--build=output/performance/20261107/baseline-build --out=output/performance/20261107/baseline-repeat --samples=1` with the frozen cache and no preparation. `baseline-repeatability.json` confirms the identical build inventory and identical home/room body budgets. Repeat timings were home LCP2,856ms (-0.42%), direct first frame9,047ms (-0.08%), SPA first frame11,399ms (+0.39%), full room14,679ms (-0.17%), relative to the five-sample baseline medians. These small differences fit50ms readiness polling/paint scheduling; the repeated run is a reproducibility diagnostic and cannot replace five-sample candidate acceptance. Both runs have zero fixture misses/failed requests; saved report privacy scans passed.

Run `npx vitest run tests/loadingMetrics.test.mjs` for the accounting/redaction regression tests. The harness is a reporter: inspect every `summary.json` gate explicitly; its process exit status alone is not an acceptance signal.

## Candidate investigation

`candidate-smoke-v1/summary.json` reduced home to301,904 bytes and room critical to1,303,668 bytes, but first-frame timing failed: direct7,378ms/SPA6,593ms. The interior request began1,179ms after navigation and finished7,354ms;25 prop/photo requests began around1,808ms and competed for the same limited download throughput. High fetch priority alone did not protect the opening frame. Candidate v2 gates object/photo request initiation on the decoded opening frame while retaining all25 in the full-room readiness and critical-byte checks.

`candidate-controlled-v2/summary.json` passed all five-sample numeric gates: home301,902 bytes/LCP1,468ms; room critical1,303,804 bytes; direct first frame3,454ms; SPA first frame2,425ms; full room7,735ms; CLS0. This is **not final acceptance**: DOM inspection found a cover layout regression (661.922px wide but5,504px high because explicit HTML height defeated responsive sizing), which pushed nearby photos outside lazy discovery and incorrectly reduced the settled-home transfer. See `candidate-v2-cover-dimensions.json` and `candidate-v2-home-layout.png`. Fix responsive cover height/wrapper styling, visually verify, and rerun the final candidate before claiming acceptance. The selected960px AVIF cover itself is28,898 bytes and no original cover was requested.

The harness now also writes per-home `homeVisual` evidence and a summary `homeVisual` gate. It checks rendered cover height against its computed CSS aspect ratio (2px tolerance), presence of prepared cover presentations, the expected number of configured home photos, positive image dimensions and successful decode. It does not scroll, replace sources, or force incomplete lazy images to fetch: photos left outside discovery by a layout regression fail this gate. These observations happen after the existing settled-home measurement and do not change the controlled timing profile or request initiation. Accounting/redaction plus visual guard tests now total7.

## V3 result before the map-readiness audit

After correcting responsive cover geometry, `candidate-controlled-v3/summary.json` passed the then-existing five-sample gates, including the independent home visual gate. The subsequent independent map-readiness audit requires a fresh v4 result below before final acceptance. The corrected home includes all3 decoded photo previews and the cover at661.922×372.328px; its selected960px AVIF is28,898 bytes and no original cover is requested.

| Metric | Baseline | Final v3 | Gate |
|---|---:|---:|---:|
| Cold home encoded bodies |22,141,067|390,683|600,000|
| Complete room critical bodies |2,019,428|1,303,832|1,800,000|
| Home LCP median |2,868ms|1,468ms|2,500ms|
| Direct room first-frame median |9,054ms|3,455ms|3,500ms|
| SPA activation-to-first-frame median |11,355ms|2,845ms|3,500ms|
| Full initial room median |14,704ms|7,722ms|12,000ms|
| Maximum CLS |0|0|0.1|

All cold home samples transferred390,683 bytes; all warm homes89,338 bytes. All direct-room critical samples transferred1,303,832 bytes; warm direct-room reloads3,624 bytes. All10 cold/warm home visual checks passed. All25 initial scene objects remain in full-room readiness. There were no failed requests or fixture misses. Home encoded bodies fell98.24%, room critical bodies35.44%; `controlled-comparison-v3.json` contains exact comparisons.

`candidate-v3-content-comparison.json` confirms unchanged36 published article identities, exact original cover references, all11 photo metadata rows and home photo selection, and zero article-body HTML differences. An independent retrospective visual-only replay of the frozen baseline (`baseline-retrospective-visual/`) confirms the same661.922×372.328 cover and3 decoded800×533 photo previews; it transfers the same22,141,067 home bytes. That diagnostic explicitly disables network/CPU throttling and contributes no timing evidence. Its source is retained in `baseline-visual-source/`; normal controlled runs retain the profile in this document.

The v3 harness source snapshot is `benchmark-source-v3/`. Syntax validation, all7 accounting/redaction/visual regression tests, and saved-report privacy scans pass. These results establish the controlled loading gates; production protocol/cache configuration, public measurements and functional/visual QA remain separate release requirements.


## Independent map-readiness guard

Review found that the earlier observer could count25 decoded objects as fully ready while the map request remained held and wall pins were absent. Two browser regressions first reproduced premature readiness at~123ms (including the expected-empty-map case), then passed after the observer was strengthened. The harness transparently observes a cloned map response body without changing or delaying the original fetch promise, requires successful HTTP/JSON completion even for an empty public map, and compares both response IDs and rendered `.carriage-wall-pin[data-point-id]` IDs against the frozen build's `/data/carriage.json`. Duplicate, missing and unexpected IDs fail. Application readiness attributes alone cannot establish this gate. The fixed baseline/current collection has10 raw wall pins.

The actual browser observer now lives in `scripts/lib/loadingObserver.mjs`, so browser regression tests exercise the same logic used by profiling. A held visible CSS-background test also verifies existing decode behavior; it passed before the map correction and is coverage rather than a separate CSS fix. Run `npx vitest run tests/loadingMetrics.test.mjs tests/loadingObserver.test.mjs` (14 tests). The normal map response completes well before final object decode in prior captures, but a final v4 profile is required with this independent guard before treating v3's full-room numbers as final acceptance.


The strengthened observer was also replayed against the unchanged frozen baseline under the original controlled profile (`baseline-map-guard-comparison/`, one direct cold/warm sample). It independently confirms10 successful response IDs and10 rendered raw pins. First frame9,083.6ms differs+0.33% from the original five-run baseline median9,053.7ms; full readiness14,717.2ms differs+0.09% from14,703.8ms. Critical bodies remain exactly2,019,428 bytes. This is a comparability diagnostic; the original complete five-run baseline remains the timing reference. Additional browser cases reject HTTP500, malformed HTTP200 JSON and a nonarray body even when the expected map is empty.

## V4 result with independent map readiness

The v4 frozen build is `candidate-build-v4/`; the complete run is `candidate-controlled-v4/summary.json`. All five-sample gates pass with the strengthened observer. Every one of15 room observations (5 direct cold,5 direct warm,5 SPA) independently confirms successful completed map JSON, the exact10 response IDs and10 rendered raw wall-pin IDs before full readiness. All10 home observations retain correctly proportioned cover artwork and3 decoded photo previews. All25 initial room objects remain required.

| Metric | Baseline | Final v4 | Gate |
|---|---:|---:|---:|
| Cold home encoded bodies |22,141,067|390,685|600,000|
| Complete room critical bodies |2,019,428|1,304,026|1,800,000|
| Home LCP median |2,868ms|1,468ms|2,500ms|
| Direct first-frame median |9,054ms|3,460ms|3,500ms|
| SPA first-frame median |11,355ms|2,846ms|3,500ms|
| Full initial room median |14,704ms|7,737ms|12,000ms|
| Maximum CLS |0|0|0.1|

Direct first-frame samples ranged3,454–3,474ms. Every cold home transferred390,685 bytes and every warm home89,339 bytes. Every critical direct-room set transferred1,304,026 bytes; warm direct reloads transferred3,623 bytes. There are no failed requests or missing fixtures. The960px modern cover remains28,898 bytes with no original-cover request. `controlled-comparison-v4.json` records exact improvements and the independent map audit; `candidate-v4-content-comparison.json` confirms unchanged36 article identities, original cover references,11 photo metadata rows/home selection and zero article-body HTML differences.

The enhanced observer source is frozen in `benchmark-source-v4/` and hashed in `candidate-controlled-v4/harness-source.json`. All14 accounting/redaction/visual/map browser tests and saved-report privacy scans pass. This v4 run established the strengthened map-readiness result; final v5 below supersedes its artifact acceptance after the final retry fixes. Production transport/cache rollout and public-origin measurements remain separate acceptance work.


## Final v5 controlled acceptance

The exact final product build, including interior retry reset/remount and strict successful-opening readiness, is frozen at `candidate-build-v5/`. The unchanged strengthened harness completed five samples per path in `candidate-controlled-v5/summary.json`; every gate passes. Its three source-file hashes are identical to v4. No measurement or product changes were introduced during this run.

| Metric | Baseline | Final v5 | Gate |
|---|---:|---:|---:|
| Cold home encoded bodies |22,141,067|390,685|600,000|
| Complete room critical bodies |2,019,428|1,304,031|1,800,000|
| Home LCP median |2,868ms|1,484ms|2,500ms|
| Direct first-frame median |9,054ms|3,452ms|3,500ms|
| SPA first-frame median |11,355ms|2,845ms|3,500ms|
| Full initial room median |14,704ms|7,728ms|12,000ms|
| Maximum CLS |0|0|0.1|

Every home cold/warm visual check passes (10 observations); all3 real photo previews decode and cover geometry remains correct. Every room observation independently verifies successful completed map JSON plus all10 expected wall-pin IDs (15 observations). All25 initial objects remain required. The selected960px AVIF cover is28,898 bytes in every cold home, with no original-cover download. Warm home transfers89,339 bytes and warm direct room3,623 bytes. There are zero failed requests or fixture misses. Saved-report privacy scans pass.

`controlled-comparison-v5.json` records the final98.24% home-byte reduction,35.43% room-critical-byte reduction and exact timing changes. `candidate-v5-content-comparison.json` confirms unchanged36 article identities, original cover references, all11 photo metadata rows/home selection and zero article-body HTML differences. `candidate-controlled-v5/harness-source.json` pins the measurement code. This is the final controlled loading acceptance artifact; production protocol/cache/public-origin verification remains separate.

## Public measurement mode and V1 outcome (2026-11-08)

Use `node scripts/profile-public-loading.mjs --public --origin=https://plusplus7.com --release=<active-release> --out=<new-public-directory> --samples=5 --region=<runner-egress-region> --network=<network-description>`. Public mode creates no loopback server, interception proxy, fixture replay or preparation cache. It uses normal TLS and applies no network/CPU emulation. Expected article/photo/object/map metadata is read from the genuine public origin and hashed without persisting signed URL values. Public timing gates are omitted; measurements are observational. Cold contexts and same-context warm reloads retain the independent visual/map/decode checks. `--resume` preserves existing attempts, including failures, and continues missing attempt numbers; it does not replace failed samples.

Public V1 targeted `20261107-loading-144402-dirty`; `output/performance/20261108/public-after/summary.json` records5 attempts for each cold home/direct/SPA and warm home/direct path. Home/direct/warm paths succeeded5/5; SPA succeeded4/5. SPA2 reached its opening frame after23.662s and had successful map JSON/10 pins, but2 prop artworks remained unavailable and full readiness never completed within240s. The original failure PNG/JSON remain intact. Its original fail-fast driver did not save network rows, explicitly recorded as unavailable rather than inferred. The series is **V1 unaccepted**, retained without replacing any failure.

V1 public medians were home LCP6,876ms, direct first frame15,363ms, direct full room72,980ms and observed SPA first frame4,890ms (all5 frame markers, including the failed full-room attempt). All recorded browser requests used `h2`. Warm reloads transferred0 response-body bytes with actual304 revalidation and eligible cache reuse. Public variance was large: successful direct full readiness ranged11.012–100.455s. Some initial samples overlapped functional probes; no causal attribution is assumed. These public seconds do not invalidate or replace the separate strict controlled profile.

The actual historical public evidence has only3 cold home samples,3 cold room samples,1 warm home,1 warm room and1 early SPA capture. Historical home LCP median6,604ms (2,636–22,892ms); room LCP median19,876ms (16,264–26,192ms). V1 room LCP median15,364ms, but historical LCP/DOM markers are not equivalent to the new independent first-frame/full-room markers. No five-run historical public baseline was invented and production was not rolled back to create one. `public-v1-comparison.json` records these counts and limitations; controlled before/after each still contain genuine five-sample sets.

V1 CDP encoded-data sums include observed HTTP/2 DATA-frame overhead: e.g.252,649 encoded-data bytes for an interior whose exact `Content-Length` is252,370, and28,137 versus28,101 for the cover. Consequently V1 totals388,823 home and1,305,642 critical-room bytes are conservative encoded-data upper bounds, not exact payload sizes; `accounting-note.json` preserves this limitation. Later public runs retain raw `cdpEncodedDataBytes` separately and use completed `Content-Length`, positive browser `encodedBodySize`, or unencoded decoded-data lengths for actual payloads, marking unresolved compressed partial bodies as upper bounds. Cached/304 bodies remain0. The payload meaning of `encodedBodySize` follows the [W3C Resource Timing specification](https://www.w3.org/TR/resource-timing/). Cross-origin zero Resource Timing values never imply zero transferred bytes.

## Corrected final controlled v6b artifact

The first v6 local build used plain rsbuild after the lossless-preview builder had restored `src/client/generated/site-data.json`; its embedded data lacked the prepared cover and referenced a missing hero hash while the public manifest expected both. The independent home visual gate rejected that artifact. `candidate-controlled-v6/stopped-invalid-build.json` records the aborted run; it is not accepted timing evidence. Rebuilding through `npm run build:public-preview -- output/carriage/public-snapshot` staged matching generated data during compilation and retained the exact36 public articles/media.

The corrected frozen build is `output/performance/20261108/candidate-build-v6b/`, with actual source copies/hashes in `candidate-source-v6b/`. Frozen release verification passes. `candidate-controlled-v6b/summary.json` completes all25 cold/warm/direct/SPA observations successfully, with no failed requests or fixture misses. Home10/10 visual checks and room15/15 independent map checks pass; all25 initial objects remain required.

| Controlled metric | Final v6b | Gate |
|---|---:|---:|
| Cold home bodies |390,683|600,000|
| Room complete critical bodies |1,304,224|1,800,000|
| Home LCP median |1,468ms|2,500ms|
| Direct first-frame median |3,457ms|3,500ms|
| SPA first-frame median |2,850ms|3,500ms|
| Full initial room median |7,734ms|12,000ms|
| Maximum CLS |0|0.1|
| Initial raw JS |269,103|270,000|

`candidate-v6b-content-comparison.json` confirms unchanged36 article identities, original cover references, all11 photo metadata rows/home selection and zero article-body HTML differences. `final-audit.json` confirms all controlled gates, visual/map observations and current source hashes. The failed local v6 and unaccepted public V1 remain separate. A fresh public series must target the new recovery release after activation.

## Accepted recovery release: public V2 five-attempt result

The final genuine public series targets active release `20261108-loading-recovery-002412-dirty` at `https://plusplus7.com`. Its report is `output/performance/20261108/public-after-v2/summary.json`; `public-v2-comparison.json` and `public-after-v2/final-audit.json` provide the comparison and independent checks. Chromium156.0.8078.4 used1440×900/DPR1 with normal TLS, no proxy/interception/fixtures and no network or CPU emulation. Main/SRE network probes stopped before the series. Recorded egress was Singapore/SG, AS396982Google LLC from the initial HTTPS geolocation lookup; physical runner location/access technology were not independently verified.

All25 observations succeeded:5 cold home,5 same-context warm home,5 cold direct room,5 warm direct room and5 SPA entries. There are no failed attempts, failed requests, unresolved payload counts or CLS; every browser request reports `h2`. All10 home visual observations and15 independent successful-map/10-pin observations pass; all25 initial room objects remain required. The selected960px AVIF is exactly28,101 bytes in every cold home.

| Public V2 observation | Median or fixed bytes |
|---|---:|
| Cold home exact encoded payload |388,327B|
| Complete direct-room critical payload |1,304,213B|
| Home LCP |5,252ms|
| Direct decoded/painted first frame |9,203.5ms|
| SPA activation-to-first-frame |4,360.3ms|
| Full initial room |14,336.1ms|
| Warm reload response-body transfer, every home/direct sample |0B|

Public timings remain variable: home LCP3,160–5,400ms; direct first frame6,719.8–46,881.9ms; full initial room11,835.3–94,432.6ms; SPA first frame3,979–9,357.5ms. The94.4-second successful outlier is retained. Public seconds are **not** tested against controlled timing thresholds; the strict controlled v6b result above remains the five-before/five-after timing acceptance.

Warm0B refers only to response bodies, not zero network traffic. The dataset contains20 real HTTP304 revalidations. `hosting-header-evidence.json` retains the separate SRE17-response header/transport check for this same active release: HTML/data `no-cache`; hashed generated/static assets `max-age=31536000, public, immutable`; mutable media `public, max-age=3600, must-revalidate`; owner/session APIs `private, no-store`; text gzip with `Vary: Accept-Encoding`. Actual browserh2 and HTTP/1.1 compatibility are verified. No new network probe was needed to assemble this evidence.

The historical public baseline still consists only of3 cold home and3 cold room samples,1 warm per route and1 early SPA capture. Historical home/room LCP medians6,604/19,876ms compare directionally with V2 home/room LCP5,252/9,196ms, with different sample counts and uncontrolled transport variance. Old room LCP/DOM markers cannot be relabelled as the new independent frame/full-room markers. No past samples were invented, no failed V1 attempt was replaced, and no production rollback was used to manufacture a baseline. The unaccepted V1 SPA2 failure and HTTP2 byte-upper-bound caveat remain intact in `public-after/` and `public-v1-comparison.json`.

**Timeout clarification:** the summary field `caseDeadlineMs:120000` names the configured timeout for each Playwright navigation/readiness/network-idle operation. It is **not an overall case wall-clock cap**; those operations occur sequentially. `timeout-semantics.json` records this explicitly. V2 has no failed case. Original V1 did not persist exact whole-case start/end times for its failed SPA2; the interval between its preceding saved warm report and original failure diagnostic is251,782ms, explicitly not an exact case duration. Its240,000ms readiness wait is not falsely described as an overall bound.

V2 uses exact completed Content-Length/browser encodedBodySize payload accounting and preserves HTTP2 CDP frame-inclusive counters separately. All payload rows are resolved, all report privacy scans pass, and the release/content/auth/rollback outcome is recorded in the [accepted recovery deployment record](DEPLOY_2026-11-08_LOADING_RECOVERY.md). No further browser runs or product changes were made after this series.

## Final exclusive public V2 acceptance

Active release `20261108-loading-recovery-002412-dirty` was measured in `output/performance/20261108/public-after-v2/`. All25observations succeeded (five each cold/warm home, cold/warm direct room and SPA), with no failed requests or unresolved byte accounting; every public gate is true. Requests useh2. Exact payloads are home388,327B and criticalroom1,304,213B; all10warm observations transfer0body bytes. HTTP/2 frame counters remain separate from actual payload sizes.

Public medians: homeLCP5252ms, directframe9203.5ms, SPAframe4360.3ms, fullroom14336.1ms, CLS0. Direct first sample full readiness94432.6ms is retained as a long-tail observation. Chromium156/1440x900DPR1, normalTLS, no fixture/proxy/emulation or concurrent probes; Singapore-labelled egress, physical location/access technology unverified. The configured120s timeout applies per Playwright operation, not as a total case cap. Controlled timing gates are not applied to public observations. Historical public baseline counts remain smaller and do not establish a matched five-run causal timing comparison.

The first failed V1 set and invalid local v6 build remain preserved. Final controlled v6b, source fidelity, actual production hosting/content/auth and required public browser/recovery checks passed. One supplementary public deferred-snow injection attempt never reached its fault assertion before an initial90s wait and remains unverified; the complete local policy suite passed. See [final deployment and rollback record](DEPLOY_2026-11-08_LOADING_RECOVERY.md) for acceptance, exact source/operation hashes and retained limitations.

Refactor reports bind inventories and timing runs to SHA256 fingerprints of every build file. Environment metadata also binds the external fixture body/metadata cache, excluding TLS private keys/certificates; controlled runs recheck both fingerprints at completion. Preparation mode cannot pass controlled comparison. Article readable/enhanced markers require the complete frozen text/structure and actual layout visibility, including article images; nonempty partial parser output does not establish readability.

Fixture preparation preserves real HTTP error statuses and response bytes as well as successful media. A replayed404 remains404 and still fails any applicable decode/request gate; it is distinguished from having no captured fixture at all. Known browser-process account/autofill/component-update endpoints are answered204 and reported separately; they are absent from page traffic and the frozen product workload. No arbitrary Google host or media URL is exempted. `browser-background.json` and QA group reports retain this classification with autofill path payloads redacted.

Readiness instrumentation must be passive. Expected article HTML is parsed into an inert template (never an active detached div that can fetch images); its signature is cached per article, and actual content is traversed without cloning or mutating it. The early observer compiles its predicate once, watches article/ancestor visibility and stylesheet insertion/removal/load, ignores unrelated metadata/navigation mutations, and disconnects after both markers. There is no debounce or added marker delay. Browser regressions are covered by `tests/articleReadiness.test.mjs` and `tests/articleReadinessObserver.test.mjs`. Any harness correction requires both immutable builds to use the same corrected driver; older attempts remain preserved and cannot be mixed into acceptance.
