# 2026-11-08 Map registration and geographic labels

Status: deployed and accepted. Active release `20261108-map-labels-123311-dirty`; deployment metadata timestamp `2026-11-08T12:36:42.117Z` / 20:36:42.117 Asia/Shanghai. User authorized deployment, and the main agent accepted candidate scope/content checks before the guarded cutover. Actual public browser/layout acceptance passed afterward.

## Scope and source

The candidate copied the actual previous production app, then overlaid exactly 14 files from the dirty local worktree:

- `src/client/carriage/MapPoint.tsx`, `Carriage.tsx`, `WallMap.tsx`, `carriage.css`.
- `src/shared/carriage.ts`, `carriageMap.ts`, `carriageTrips.ts`.
- `src/client/CarriageMapManager.tsx`.
- `config/carriage-placements.json`.
- `tests/carriageMapLabels.test.ts`, `carriageMapLayout.test.ts`, `carriageMapStore.test.ts`, `carriage-build.test.ts`.
- `scripts/qa-carriage-map-registration.mjs`.

Source comparison found only these files and the build-generated manifest different from the previous app. Source SHA256 for every overlaid file is retained in stage/local `candidate-metadata.json`. Environment and package-lock bytes compare identical. No local fallback build/private cache was uploaded. The unrelated reading-radio feature and `add-private-goaccess-diagnostics` proposal were not included. Local HEAD `3169bf09db92ac9d720c7e6e7462c8e657488e47` identifies the workspace baseline, not the complete deployed source.

Patch archive SHA256: `8160253ba475a041550967fb4f4ab2a53b7b7b93caf714ef29a034c35dbfe8ff`.

The expanded map now stays square beside its legend, so projected HTML pins share the SVG's geometry across viewport/layout zoom changes. Labels preserve the already confirmed geographic names through source validation, owner editing/saves and public builds. Labels appear on wall hover and expanded hover/focus; grouped points preserve distinct member labels. Tooltip placement accounts for map/pane/viewport bounds, layout zoom and ancestor scrolling. Old unnamed records remain valid with hemisphere-coordinate fallback. Existing content selection and the 100 km grouping limit remain intact.

## Content and map boundaries

Fresh preflight found `/var/www/cirno11/owner/carriage-map.json` still absent. The configured map path therefore used the 17 reviewed seed placements and zero trips. Absence was checked again under API exclusion before activation. No saved owner content was overwritten or new independent trip invented. The active source seed supplies all 17 confirmed labels; future ordinary owner saves/builds preserve them through the new validation/resolution logic.

The new map's coordinates, point IDs, target identities and target order were deep-compared against the actual previous public release after stripping only optional `label`; all were unchanged. All 17 raw points now have labels. There are still 20 content references, 11 distinct photos, six distinct articles, 14 overview groups and 25 scene objects. No new geographic inference was added.

The candidate ran actual production `npm run build:static`, including the configured production content provider and genuine server-held cover/media cache. `verifyRelease` passed. Comparison retained all 36 exact article HTML bodies, 97 inline image references, 11 photo metadata records, hero metadata, post/source-cover metadata and the genuine 28,101-byte 960px AVIF cover.

## Checks and actual operation

Local main-agent acceptance: `npm run check`, 318 tests, static build/release verifier and independently reviewed real Chromium map tests passed. These include the four viewport widths × four CSS layout zoom factors and a forced 182px narrow map; local fallback build bytes were not used for production.

Target candidate checks passed:

- `npm run check`.
- 304/304 Vitest cases with `loadingObserver.test.mjs` (six Chromium cases) and `carriageMapLayout.test.ts` (one Chromium case) explicitly excluded because the host has no Chromium. Reading-radio tests are absent from this intentionally narrower production source.
- Eleven nginx Python tests, three hosting Node tests and six Linux maintenance integration cases using disposable processes.
- Full production static build, `verifyRelease`, exact content/map comparison and 14-file source-scope/hash verification.
- Isolated API at `127.0.0.1:4010` with a private clone of publish state: session 200, anonymous map 401, authenticated map 200 with 17 labeled seed points / zero trips, owner release read still identifying the previous live release. Probe startup could not restore/rewrite the live publish ledger.
- Preflight hosting check: h2/Home 200, HTTP/1.1 compatibility and 17 route/cache/media checks without error.

Executed `bash /var/www/cirno11/staging/20261108-map-labels-123311-dirty/ops/activate-loading.sh` over SSH. The existing API-maintenance transaction proved public API 503, drained upstream sockets, STOPped verified old PID 23803, rejected pending publication and captured rollback state. It verified candidate/rollback releases and content, created the immutable release, carried forward only old hashed `static/` files for open tabs, stopped the isolated probe, backed up the complete old app, switched app/current/publish ledger and allowed systemd restart. Owner/API health and loopback binding passed before maintenance was removed.

No nginx/DNS change or nginx reload occurred. nginx SHA256 stays `4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299`.

## Public acceptance

SRE public HTTP/content checks passed for Home, Blog, Photos, Lab, carriage and admin entry; session 200; anonymous owner map 401; authenticated map 200 with exact reviewed labels; owner release state identifies the new release. API caching remains `private, no-store`. `/data/carriage.json` deep-equals the active seed, contains 17 labels / 20 references, and retains the expected 14 groups with Yunnan separate from Tibet. All 36 public article HTML payloads and all 11 photo records match the candidate. The main agent independently fetched and normalized/deep-compared the public map against the reviewed local config.

Public bundles match active candidate bytes, and public Home references the current entry:

- `index.d2230086.js`.
- Room `20.67fc7282.js`.
- Room CSS `20.341f88e4.css` (18,501 bytes).

Post-cutover `verify-loading-host.mjs` again passed all 17 response checks, including actual h2, legacy HTTP/1.1, cache policies, media, gzip and Vary, with no errors.

Main agent ran **unmocked actual public Chrome QA** using `node output/deploy/map-registration-public-browser/verify-public.mjs`, without HTTP interception or response substitution. It passed four viewport widths × four CSS layout zoom factors, with maximum visible-dot/SVG registration error **0.021344260045915206px**; tooltip bounds, wall location label, grouped location names, hover persistence, keyboard access, Escape dismissal and content selection all passed. A forced 182px map at 150% CSS layout zoom also passed tooltip bounds. Main agent visually inspected `hover.png` and `narrow.png`: markers registered, grouped location text complete, and the narrow tag flipped downward without clipping. Evidence and `focus.png` are retained in `output/deploy/map-registration-public-browser/`.

The narrow-map override changed only temporary browser styles. This acceptance establishes CSS layout zoom behavior; it does not claim native browser-toolbar zoom or a new full performance benchmark.

## Final state, evidence and rollback

- Active static: `/var/www/cirno11/current` → `/var/www/cirno11/releases/20261108-map-labels-123311-dirty`.
- Active app: `/var/www/cirno11/app`.
- API: `cirno11-api.service` active, PID 25194, listening only at `127.0.0.1:4000`.
- Publish ledger: succeeded, active release `20261108-map-labels-123311-dirty`.
- Probe port 4010, maintenance flag and saved owner map override are absent. Environment remains byte-identical to the previous complete app.
- Disk after deployment: 1.2 GB free / 95% used on the 20 GB root filesystem. No old releases, content or rollback backups were deleted; retained deployment copies account for part of the usage. Later cleanup needs its own considered retention scope.

Stage evidence is retained under `/var/www/cirno11/staging/20261108-map-labels-123311-dirty/` and local ignored `output/deploy/20261108-map-labels-123311-dirty/`: source/operation scripts, metadata/hashes, tests, source-overlay verification, content comparison, API/public map verification, hosting verification and activation log. No secret/environment bytes were copied into the public record.

Rollback preserves the previous complete app at `/var/www/cirno11/app-before-20261108-map-labels-123311-dirty`, static release `/var/www/cirno11/releases/20261108-map-review-120951-dirty`, and protected ledger/pointer backup under `/var/www/cirno11/backups/20261108-map-labels-123311-dirty/`.

```sh
ssh admin@plusplus7.com 'bash /var/www/cirno11/staging/20261108-map-labels-123311-dirty/ops/rollback-loading.sh'
```

The retained rollback transaction applies the same ingress/drain/STOP/no-pending exclusion, restores app/static/publish state and proves service health before reopening API ingress. It does not alter nginx or persistent owner/media data. If a new owner map override has been saved since deployment, inspect/preserve that data before any later rollback; do not discard owner changes.

Activation script SHA256: `3034ee5245d06f2810d124d33985195b9a30feec6892095590e996a93297b38d`. Rollback script SHA256: `de26586e1329991fda6c807ada7b004ff3dbd356e1063b4ab877f650b9765728`.
