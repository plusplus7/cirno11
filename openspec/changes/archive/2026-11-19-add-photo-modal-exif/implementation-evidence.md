# Implementation evidence

## Current follow-up status

The owner subsequently requested server-persisted EXIF. Tasks5–6 and `server-cache-design.md` replace the deployed first version's browser-extraction behavior. The service-side implementation was deployed after the owner's explicit “部署到线上” authorization at 2026-11-17T09:31:26.512Z. Active production release is `/var/www/cirno11/releases/20261117-photo-exif-cache-dirty`; it replaces the earlier browser-reading release. Real production backfill, cache reuse and independent public stored-caption/zero-metadata-Fetch acceptance pass. [Deployment and guarded rollback record](../../../../resources/DEPLOY_2026-11-17_PHOTO_EXIF_CACHE.md).

### Server persistence authorized deployment — 2026-11-17

- The actual live app/content/config/env/map were copied into isolation. Scope: eight source writes and deletion of the two obsolete browser modules; original App lazy route/fallback, CSS, packages, shared dependencies and unrelated dirty changes remain preserved. Overlay SHA256: `19ba644eb3aeaeace6b752673071107fc69473741adbe64cca1e498455d0e754`.
- The real production build has 37 articles and 12 photos. Backfill yields 11 captions (six local originals plus five Azure JPEGs) and one valid-empty Azure PNG. All 37 article payloads, 25 media files, map/scene/search-index/CSS/sitemap/robots remain byte-identical. Manifest differs only by exif/build timestamp; Atom only by root build timestamp. Owner map is unchanged.
- `/var/www/cirno11/photo-exif-cache` is private and persistent, admin-owned 0700, with 12 hash-named admin-owned 0600 JSON files containing exactly version plus caption/null and no raw URL/SAS/GPS. No environment mutation; live `PHOTO_EXIF_REFRESH` is not enabled. Existing exifr installation is reused without modifying any dependency target.
- Two independent real candidate build-helper/service processes with all remote Fetch blocked and local prefix reads counted each returned exact metadata with remoteRequests=0 and localPrefixReads=0. The actual live app helper passed the same check after activation. Valid-empty results also reuse the disk cache.
- Production build and candidate/new/old/active release verification pass at 269550 initial bytes = 189070 React + 80480 `index.260beca2.js`, below unchanged 270000. No gate was relaxed. Fresh main local validation: 59 files/502 tests, typecheck/format and strict spec pass. Logs: `output/photo-exif-server-deploy-{tests,typecheck,format}.log`.
- Guarded activation at 2026-11-17T09:31:26.512Z updates source/dist/current/ledger and restarts only API. All 541 source/173 dist files, env/map/ledger/media/dependency postguards pass; API and guestbook remain active, guestbook PID957 unchanged; 21 public expected-status HTTP checks pass. No nginx reload, Azure/CORS edit, guestbook restart, cleanup, commit or archive.
- Independent actual public probe first failed with missing persisted-manifest EXIF (`output/photo-exif-server-public-before.log`). After activation, `scripts/qa-photo-exif-live.mjs` displays Azure photo `1794326066250-a4be427d-380` caption `NIKON Z 8 · 86mm · f/6.3 · 1/400s · ISO 64` across reload/reopen, with metadataRequests=[] and no injection/mocks (`output/photo-exif-server-public-after.log`, `output/photo-exif-persisted/live-result.json`). This does not claim completed full-original decoding or a new global performance measurement.
- Guarded rollback to `/var/www/cirno11/releases/20261117-photo-exif-v3-dirty` restores old source/browser modules/dist/ledger/current and preserves private cache; prepared and syntax-checked, not executed. Transaction SHA256: `e81fd74eb058d7e5ba14344beb5c235c6935a27daa48f8a62927e07fa23e6563`. Full command/report/rollback details: deployment record above. Private evidence: `output/deploy/20261117-photo-exif-cache-dirty/`.

The following implementation-stage notes are historical local evidence; the production status above is current.

### Server persistence implementation and verification

- Added `PhotoExifService`, shared five-field formatter, optional bounded `PhotoEntry.exif`, and the common build/preview integration. Cache defaults to the private media-sibling `photo-exif-cache/` directory, supports `PHOTO_EXIF_CACHE_ROOT` and one-time `PHOTO_EXIF_REFRESH=1`, and survives application/release rebuilds. Cache files hold version plus caption/null, never source URLs or full EXIF. Browser hook/parser modules and their obsolete lifecycle tests were removed; the modal renders published text directly.
- First cache-contract run with empty implementation:9failed/1passed (`output/photo-exif-server-red.log`). The new public-field validation test also failed before the validator was added (`output/photo-exif-validation-red.log`).
- Independent review found exifr silent parser errors could be mistaken for empty metadata. Reproduced with a truncated JPEG followed by complete bytes at the same URL: one failed regression test before the fix (`output/photo-exif-server-truncated-red.log`). The service now rejects nonempty parser errors before writing any cache. Reviewer rechecked and found no remaining material blockers; independently reran37targeted tests successfully.
- Current targeted tests:37passed across service/formatter/validation. They cover success and valid-empty reuse across new instances, source changes, local replacement, explicit refresh, corrupt-cache recovery, temporary/HTTP/MIME/redirect/parser-failure retries, local path and symlink containment, SAS restrictions, ignored Range, metadata beyond256KiB, hanging header/stream ten-second deadlines, concurrency2 and no signed URL contents in cached JSON.
- Actual older public snapshot backfill:11photos, four real Azure JPEG captions and one valid-empty PNG were persisted. Six site-local originals are absent from this local workspace and were omitted; they must be backfilled against real production media during deployment. No photo source/URL/title/date was rewritten.
- A separate standalone Node/tsx process called the real build helper twice with all remote Fetch forcibly rejected: both runs returned four cached captions and remoteRequests=0. Success and valid-empty Azure results were reused from disk, not from browser memory or a parser singleton.
- Browser red run against the old frontend with enriched metadata and blocked original Fetch failed to find the caption (`output/photo-exif-persisted-browser-red.log`). After switching the frontend, `node scripts/qa-photo-exif.mjs` passed: published text remains visible after reload/reopen/switch, no original metadata Fetch, no parser chunk loaded on open, async page loading/failure/retry still usable; four inspected1440/390px normal/doubled-text captures. Images are controlled JPEG fixtures; metadata extraction is real server-produced text. Evidence: `output/photo-exif-persisted/{result.json,caption-*.png}` and `output/photo-exif-persisted-browser.log`.
- `npm test`:59files/502tests passed (`output/photo-exif-server-tests.log`). Typecheck passed (`output/photo-exif-server-typecheck.log`); full format check passed (`output/photo-exif-server-format.log`). A fixture Response ArrayBuffer typing issue found during initial typecheck was corrected; no product behavior was changed for that fixture fix.
- Normal `npm run build:static` passed (`output/photo-exif-server-static-build.log`). Complete36article/11photo snapshot preview built and passed verifyRelease with266693raw initial-JS bytes, below unchanged270000 (`output/photo-exif-server-preview-final.log`). The snapshot is older than production37/12; production-content budget and missing local originals require their own deployment candidate checks. Tracked generated source was preserved before static fallback generation and restored afterward; final preview restoration is recorded separately below.
- Current operations/invalidations/production-preservation requirements are documented in `resources/PHOTO_EXIF.md` and linked from AGENTS/ENGINEERING/QA. No production metadata/cache/config/app changes were performed for this follow-up.
- Final preview restoration passed (`output/photo-exif-server-preview-restored.log`); `verifyRelease` passed again and the generated-source comparison returned0. The browser suite was rerun against that final restored build and passed (`output/photo-exif-persisted-browser-final.log`). `git diff --check` and strict OpenSpec validation passed. All18tracked tasks are complete, with the original13representing the previously deployed phase and the added5representing this locally verified service-side phase.

## 2026-11-17 baseline and source investigation

- Work in the existing checkout, preserving unrelated dirty changes. No production changes or content/media writes.
- Runtime: repository-local `output/guestbook-runtime/node-v22.12.0-darwin-arm64/bin/node` (22.12.0), matching the project's native SQLite ABI; the default shell Node is 27 alpha.
- Before implementation, `npm test`: 57 files / 475 tests passed. Log: `output/photo-exif-baseline-tests.log`.
- Initial unit red run with empty implementations: 15 failed / 5 passed, including expected missing caption and missing stream cancellation. Log: `output/photo-exif-red.log`.
- Initial browser red run against the existing Photos component: `.photo-modal-exif` absent; expected full caption assertion failed. Log: `output/photo-exif-browser-red.log`.

### Real public references (read-only probes)

- Site-local original photo `1778412619474-8bec4ba9a7c98`: GET with `Range: bytes=0-262143` returned 206, `Content-Range: bytes 0-262143/20891036`, image/jpeg, 262144 bytes. Same result with and without `Origin: https://plusplus7.com`. Same-origin browser reads do not require an Allow-Origin header.
- Parsing that bounded real prefix with exifr 7.1.3 yielded `Model: NIKON Z 8`, `FocalLength: 125`, `FNumber: 6.3`, `ExposureTime: 0.04`, `ISO: 250`. Expected formatted text: `NIKON Z 8 · 125mm · f/6.3 · 1/25s · ISO 250`.
- Azure original photo `1785487906315-0f1516d5-911`: 409, application/xml, 248 bytes, no Allow-Origin or Content-Range, both without Origin and with the site's Origin. The source is blocked for real EXIF validation; no conclusion that CORS alone caused it. Signed query values and raw error bodies are omitted.

## Bounded reader and formatting

- `npx vitest run tests/photoExif.test.ts`: 20 tests passed after implementation; `npm run check`: passed.
- Tests use real Sharp-generated JPEG/EXIF and real exifr parsing. Covered five-field ordering, selective/invalid/empty metadata, fractional/long shutter times, HTTP 200/206, oversized ignored-Range responses, 409, fetch rejection, corrupt data, ten-second hanging-stream deadline and modal cancellation.
- exifr 7.1.3 added exactly; package and lockfile diff adds one dependency (no unrelated package upgrades). Install audit reports 15 existing-tree advisories; no automatic upgrade performed.

## Browser harness investigation

- Development-only route.fetch proxy buffered unfinished responses and outlived its disposed request context, making cancellation evidence invalid. Retain `output/photo-exif-browser-dev.log` as the failed attempt.
- The final harness must use a production build and direct loopback HTTP fixture responses for stream cancellation, timeout and encoded transfer evidence, without that buffering proxy.

## Lifecycle, browser and independent review

- Expanded reader tests: 23 passed. Added valid EXIF beyond the prefix (must stay omitted), ten-second no-header fetch abort and already-canceled selection checks.
- `tests/photoExifLifecycle.test.ts`: 3 Chromium tests passed. The real React hook is bundled with a controlled optional reader that can complete after cancellation. Verified completed/empty caching, distinct full URLs with changed query signatures, canceled-result exclusion, close/reopen, replacement and late-result isolation. Removing the stale-result guard produces one failing lifecycle test; restoring it yields 26/26 passing targeted tests. Mutation log: `output/photo-exif-lifecycle-mutation.log`.
- esbuild 0.27.7, already installed transitively through tsx, is explicitly declared as a dev dependency for the lifecycle/live browser harnesses (no version upgrade).
- Independent requesting-code-review review: no concrete production-code defects. One P2 validation issue found: the CORS test initially asserted absent text while a request could still be pending. Corrected by awaiting CDP `Network.loadingFailed.corsErrorStatus`; final controlled run records `MissingAllowOriginHeader` and verifies the independent original image actually decoded.
- Production-build browser fixture check passes with eight inspected screenshots. Includes full/partial/empty/HTTP failure, browser-confirmed CORS failure, unfinished response cancellation and ten-second timeout (response closed with `writableEnded=false`), cache, isolated async chunks and a 262144-byte prefix. Root/caption font doubling is a text-size fixture, not native toolbar zoom.
- CDP finished metadata transfer sizes include response headers: typical samples 4551–5766 bytes; large sample 262416 encoded bytes for 262144 body bytes. Raw results: `output/photo-exif/result.json`. No query strings are recorded.
- Final post-review browser rerun: passed (`output/photo-exif-browser-final.log`), including CDP-observed 262144 received body bytes for the large sample, explicit `MissingAllowOriginHeader`, and both unfinished-response aborts. The received-body counters also cover canceled requests that may omit a loadingFinished event.
- Screenshot inspection: full metadata stays subordinate to the title; very long unbroken model wraps within 390px at doubled text sizes, with original image and close control remaining visible. Screenshots are controlled JPEG fixtures, not real-photo visual acceptance.

## Live browser source check

- `node scripts/qa-photo-exif-live.mjs` respects production CSP using a same-origin browser-only script fixture containing the local reader, without changing server files/config. The initial inline injection was blocked by CSP and was replaced with this allowed script-loading mechanism.
- Real same-origin browser Fetch returned 206 and the local reader produced `NIKON Z 8 · 125mm · f/6.3 · 1/25s · ISO 250`; no CORS failure. Real full-original decode did not complete within the 20s observation deadline, so that check is recorded as unsuccessful, not inferred from successful metadata reading.
- Azure reader returned no caption within its bound and had no browser-readable response recorded. Earlier Node probes separately observed 409; successful Azure EXIF/CORS compatibility remains externally unverified. The feature's hidden-on-failure behavior is established with controlled tests, not claimed from that unavailable original.
- Evidence: `output/photo-exif/live-result.json` and `output/photo-exif-live.log`. This is source accessibility evidence using local code, not evidence of a production deployment.

## Build validation

- `npm run build:static` completed against local fallback content. It regenerates a small fallback manifest; the previously tracked generated manifest was preserved and restored byte-for-byte afterward.
- A bare Rsbuild-only build cannot satisfy release verification because it omits route documents (`dist/404.html`); the initial release check correctly failed on that missing file. This is a build-step limitation, not an EXIF runtime failure.
- `PUBLIC_BASE_URL=https://plusplus7.com npm run build:public-preview -- output/carriage/public-snapshot` completed with 36 articles, preserving original HTML/media references and restoring the tracked generated manifest. Full preview is the final release-verification and browser target.

## Final integration checks

- `npm test`: **59 test files / 501 tests passed**, zero failed (`output/photo-exif-tests.log`).
- `npm run check`: passed; `npm run format:check`: all matched files use Prettier (`output/photo-exif-format.log`).
- `npm run build:static`: passed (`output/photo-exif-static-build.log`). Full-content preview build: passed, 36 articles (`output/photo-exif-preview-build.log`).
- `verifyRelease('./dist')`: passed after the complete preview build, including public bundle isolation, route documents and budgets. Final initial JS is **268114 raw bytes** (79046 application + 189068 React), below 270000. EXIF parser/reader are separate async chunks requested only on modal open, absent from Home and unopened gallery script requests.
- Preserved generated manifest comparison (`cmp` against `output/photo-exif-build-backup/site-data.json`): exit 0. No tracked content or generated manifest changes remain from builds.
- `openspec validate add-photo-modal-exif --strict`: valid. `git diff --check`: passed. EXIF diff inspected separately from pre-existing dirty changes.

### Acceptance mapping

| Specification | Fresh evidence |
| --- | --- |
| Five fields, selective omission, order, smaller/wrapping caption | 23 reader/formatter tests; full/partial/empty browser scenarios; eight visually inspected captures |
| Independent image and close controls, no placeholders | Real decoded fixture image during full/CORS scenarios; caption absent on empty/error; close while pending |
| No metadata work before opening | Final build browser script/request inventory in result.json |
| Finite bytes/time; no full retry | Unit 200/206, ignored Range, metadata beyond prefix, no-header/stream deadline; actual HTTP prefix and canceled unfinished response checks |
| Cache by exact source, no stale cross-photo results | Three real-hook Chromium tests including changed signed query; deliberate guard-removal mutation fails |
| Real source accessibility remains explicit | Live same-origin browser EXIF succeeds; full-original decode deadline and Azure failure separately recorded; neither is presented as successful real Azure support |

All product behavior is verified with controlled inputs. External source failures are documented limitations of optional metadata, not a dependency on changing production configuration. No deployment or archive has been performed.

## Follow-up: actual preview Azure diagnosis

The earlier Node/live source investigation selected `src/client/generated/site-data.json`, a legacy source manifest restored after preview builds. Its Azure URLs lack SAS. That explains its 409 `PublicAccessNotPermitted` responses, but does **not** describe the URLs embedded in the preview build. The preview and current public manifests have signed Azure references. The optional live QA script now selects `dist/data/manifest.json` (or `QA_EXIF_BUILD`) to match the actual built UI.

Read-only follow-up against signed preview URLs:

- Azure PNG `1785488133451-2dd3635c-20e` and JPEG `1785487906315-0f1516d5-911` returned HTTP 206 to Node Range requests, with SAS expiry in 2046. Their responses had no `Access-Control-Allow-Origin` for `http://127.0.0.1:4177`; the PNG also lacked that header for `https://plusplus7.com`.
- Real Chromium at the local preview opened the Azure PNG successfully (`complete=true`, natural width 1535), while the metadata Fetch failed with CDP CORS error **MissingAllowOriginHeader**, `net::ERR_FAILED`; no EXIF caption appeared.
- Thus the preview's specific failure is browser cross-origin byte access. It is not explained by expired/missing SAS, unreadable image display, or proven absence of EXIF. Azure Blob CORS must permit the relevant frontend origins for this frontend-only approach; no storage-account settings were changed.
- The historical 409 and initial live-result.json remain evidence of the legacy source probe, not the signed preview's runtime behavior.

### After owner CORS configuration

- Rechecked on 2026-11-17: signed Azure Range responses now include `Access-Control-Allow-Origin: https://plusplus7.com` for the production origin, with HTTP 206.
- The local reader running in an ephemeral page at the real production origin successfully extracted the signed Azure JPEG `1785487906315-0f1516d5-911`: **NIKON Z 8 · 130mm · f/6.3 · 1/640s · ISO 200**, with no browser CORS errors. This verifies actual Azure EXIF compatibility for that sample; it does not deploy the UI.
- `http://127.0.0.1:4177`, `http://localhost:4177` and `http://localhost:3000` still receive no Allow-Origin header. Actual local-preview reads of two Azure JPEGs fail with `MissingAllowOriginHeader`. Local preview requires its exact origin to be allowed as well.
- Updated evidence: `output/photo-exif/live-result.json`, `output/photo-exif-live-after-cors.log`, `output/photo-exif/azure-after-cors.json`. Storage configuration was changed by the owner, not this agent.

### Local-origin CORS confirmed

- After the owner's follow-up configuration, actual Chromium at `http://127.0.0.1:4177/photos` displayed EXIF for both signed Azure JPEG samples, with HTTP 206 and `Access-Control-Allow-Origin: http://127.0.0.1:4177`, no CORS errors.
- 冈仁波齐: `NIKON Z 8 · 130mm · f/6.3 · 1/640s · ISO 200`.
- 纳木那尼峰: `NIKON Z 8 · 97mm · f/6.3 · 1/100s · ISO 500`.
- Evidence: `output/photo-exif/azure-local-cors-recheck.json` and `azure-local-cors-fixed-{1,2}.png`. The current local preview now verifies the actual end-to-end UI with Azure originals, without a metadata proxy or CORS bypass.


## Authorized production deployment — 2026-11-17

Owner explicitly authorized deployment with “上线吧”. Specialized SRE used actual live app/content/config/env/map as baseline, preserving unrelated dirty work and all existing RSS/home icons,37 articles,12 photos and guestbook. No local stale generated/dist snapshot or Azure/CORS configuration was deployed. Full operations, exact hashes and guarded rollback: [deployment record](../../../../resources/DEPLOY_2026-11-17_PHOTO_EXIF.md).

- First production build passed compilation but `verifyRelease()` correctly rejected270646 initial bytes (React189070 + index81576),646 over the unchanged270000 budget. Failed V1 remains preserved.
- Scoped fix: lazy-load the Photos route with loading status and matching readable alert/reload on failed chunk. Browser failure test was observed red before fallback; final green harness verifies direct/SPA/Back, delayed gallery loading, failed-chunk alert with retained header, retry recovery, and prior EXIF scenarios/eight screenshots. Evidence: `output/photo-exif-lazy-{browser-final,preview-build}.log`.
- Final fresh501 tests/59 files, typecheck and formatting pass: `output/photo-exif-lazy-{tests-final,typecheck-final,format-final}.log`. Complete local preview and release verification pass; production build uses actual37/12 content.
- Final immutable production V3 release `/var/www/cirno11/releases/20261117-photo-exif-v3-dirty` passes269023 initial bytes,977 below the same gate (React189070 + `index.d459b7b6.js`79953). No threshold relaxed. V2 is separately retained, and the early V3 check of in-progress old dist is explicitly excluded from acceptance.
- Final seven-file overlay SHA256 `f77ffb4d919c1add3169479e5ef34ca0556cdbd4c0f57ff6a44d7c271438495e`; App SHA256 `cefd8f7cb8ccac000ae61135d8c4dcb4dbfd714f77364935d3e76317f56a6e17`. No backend logic changes.
- Activated at2026-11-17T08:37:50.468Z. API restart/health succeeds; guestbook PID957 unchanged; all post-source/dist/env/map/ledger/dependency guards pass. exifr is independently staged/integrity-verified and installed at `/var/www/cirno11/dependencies/exifr-7.1.3`; existing physical dependency targets are untouched and preserved. Owner app can resolve parser and existing esbuild0.27.7 for publishing.
-37 article payloads remain byte-identical; manifest semantics match except generatedAt/dateBasis rollover; map/scene and owner map unchanged; Atom37 entries preserved. Active release verification and21public expected-status HTTP checks pass.
- Rollback to `/var/www/cirno11/releases/20261116-rss-home-icons-dirty` is prepared, syntax-checked and guarded, not executed. No nginx reload, guestbook restart, artifact cleanup, commit or archive. Private deployment evidence: `output/deploy/20261117-photo-exif-dirty/`.


Independent public Chromium acceptance at `https://plusplus7.com/photos` passed with actual deployed code, normal CORS/TLS and no injection or response mocks. Azure sample 纳木那尼峰 (`1785487874588-100c266d-9c0`) shows `NIKON Z 8 · 97mm · f/6.3 · 1/100s · ISO 500`. One `Range: bytes=0-262143` metadata request occurs; reopening reuses the cache. Metadata font is smaller than title, and desktop/mobile layouts have no horizontal overflow. Evidence: `output/deploy/photo-exif-public/{after-deploy.log,result.json,desktop.png,mobile.png}`. These first screenshots were captured before the full original finished decoding and establish caption/layout behavior, not completed original-image visual acceptance. The separate decode-focused observation timed out after45 seconds waiting for the full Azure original (`complete` and positive `naturalWidth`), retained in `after-deploy-decoded.log`. Completed full-original public visual acceptance is therefore unverified; successful bounded metadata reading does not imply completion of that independent full image request. This functional verification is not a new global performance measurement.
