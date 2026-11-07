# 2026-11-07 Loading optimization deployment

**Status: original optimization deployment superseded by the [2026-11-08 recovery correction](DEPLOY_2026-11-08_LOADING_RECOVERY.md).** The first public performance set was not accepted and remains retained below. Configuration/SRE evidence describes the initial cutover; the successor record identifies the current app/static pointers. Cutover finished approximately2026-11-07 15:57:40UTC /2026-11-07 23:57:40Asia/Shanghai. Public verification continued after midnight locally.

## Initial cutover application and rollback targets

- Origin/SSH: `https://plusplus7.com`, `admin@plusplus7.com`.
- Active static: `/var/www/cirno11/releases/20261107-loading-144402-dirty`; `/var/www/cirno11/current` points here.
- Active app: `/var/www/cirno11/app`; supervised by `cirno11-api.service`, Node v22.23.4 at `/var/www/cirno11/node-v22.12.0-linux-x64/bin/node` (directory label differs from the binary version).
- API after cutover: PID19892, listening only at127.0.0.1:4000. Temporary candidate listener4010 is stopped; maintenance flag is absent.
- Complete previous app: `/var/www/cirno11/app-before-20261107-loading-144402-dirty`.
- Previous static: `/var/www/cirno11/releases/20261106-carriage-095200-dirty`.
- Publish-state/service/pointer backups: `/var/www/cirno11/backups/20261107-loading-144402-dirty/`.
- Root-owned nginx backup/tool: `/root/cirno11-ops/20261107-loading-144402-dirty/nginx-backup/`, sibling `nginx-loading.py`.
- Operation/evidence stage: `/var/www/cirno11/staging/20261107-loading-144402-dirty/`.

Production `.env`, persistent `/media`, `/owner/carriage-map.json` configuration and existing publish history were preserved. The owner-map override was absent before/after, so the configured seed remains10placements/0trips. No production fixture or content edit was created. Previously hashed `/static/` files alone were copied forward without overwriting, justified by proven unchanged source content, to support already open tabs; old data/generated/media trees were not copied.

## Source and build evidence

HEAD `6703b5f3ce71d0529cc920d57d5aa50e0984af64` plus uncommitted carriage/loading changes; no commit/push requested. Initial source archive SHA256 `039d67602b6745bed53cdbe6751e228ce28dc96e6faf449e4c02a67fdd3dfbfe`; final V5 archive `494c2180bd0013e40616ebb656433d79ebaadb9940b0df1b8f9a8fb98fd98735`; final V6/ops overlay `265061b88d9224b044f73b29b3e162fb51a86edbd916d9f5e664407c0071c1d1`. Source staging excluded local `.env`, local owner overrides, private caches, frozen benchmark output and generated public data. Exact package-lock comparison allowed reuse of the complete existing toolchain; production environment/fallback data were copied only on-server. Final runtime hashes matched local files:

- Carriage.tsx `f6ab09c8b93742e2f36a9bfe024a79fbf9a209ca754c42e380eb94eefcaa4d8b`.
- useDecorativeAssets.ts `e47b446fb9db3661cd2348c5d1aa20c4fb9256b41d5b89f3e47b049b62d7cf87`.
- carriage.css `3d1d7c60f4923847273fec8428547ef7f53229dd65cea5350564a58c54a2c7cc`.

Final actual configured production build, typecheck and `verifyRelease` passed. Remote Vitest reported289total/283passed; six loadingObserver browser cases could not start because Chromium is absent on the server. They are not counted as passing remotely; the complete289-test suite passed independently locally. SRE checks passed11 nginx Python tests,3 hosting Node tests and six Linux maintenance integration cases exercising actual STOP/CONT only on disposable children. All three operation scripts passed bash syntax checks. An unnecessary earlier `node --test` invocation of a Vitest file was corrected; no test expectation was weakened.

Candidate loopback4010 probes passed before activation: session200, anonymous map401, authenticated map200 with10placements/0trips, releases200. Both staging and final public comparison preserved all36 HTML bodies,97 inline image references,11 photo metadata records, hero/post/source-cover/map metadata,10 map points and25 scene objects.

## Genuine production cover

Initial30s streaming timeouts omitted the optional current cover; these candidates were rejected. The genuine published Azure JPEG is21,780,071bytes. The existing safe preparation helper warmed the **server-local private cache** using a bounded120s deadline, with unchanged TLS/destination/byte/pixel checks; download completed in108,575ms. No private local fixture/cache was uploaded. A subsequent normal production build used its default30s deadline and verified cached bytes via `TRANSIENT_CACHE_REUSE`. The actual960px AVIF is28,101bytes at `/generated/covers/bc9959cd3ee837bf8dd2-960.avif`, present in the final release and publicly served200 as `image/avif`. Original source references remain intact. Private input cache is outside the nginx static root.

## Executed configuration and cutover

The user ran the reviewed `operator-apply.txt` command over SSH with sudo: verify staged script hash, install exact script into root-owned0700 directory, reverify, then apply using source/candidate hash guards. Tool SHA256 `49718efd6461e4c5fed8dc8a66675aca565ce95411a5e5c31ce81cf4cf0f2483`; original nginx SHA `a647d5449da035ed3cda05fca7f29c1a2e6f5ac83dbf80cb8357d2a72cc5c050`; applied SHA `4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299`. The tool backed up, tested the root-owned temporary candidate with nginx, atomically replaced `/etc/nginx/nginx.conf` and reloaded. Operator returned `applied:true`. SRE independently confirmed the live hash, actual h2 home200, HTTP/1.1 compatibility and API/data cache policies before creating `ROOT_NGINX_VERIFIED.json`.

SRE then executed `bash /var/www/cirno11/staging/20261107-loading-144402-dirty/ops/activate-loading.sh`. The operation:

1. Verified accepted/config markers, exact hashes and old pointer.
2. Created owned API maintenance flag; public GET session and POST publish returned503. Drained all established4000 sockets, STOPped verified old PID14767, confirmed kernel stateT and no pending publish, then snapshotted state.
3. Verified candidate/rollback releases and unchanged content; created immutable release plus metadata, stopped candidate4010, preserved old app, atomically switched app/static and publish ledger.
4. Killed only the frozen verified old PID; systemd restarted new PID19892. Checked direct session/owner map/releases, current app cwd, exact loopback binding and no4010 listener; then removed guard and verified public session200.

Independent review cleared the originally identified publish-state race after this exclusion was added. Failed reopening re-closes ingress before recovery; uncertain recovery retains maintenance. See [LOADING_SRE.md](LOADING_SRE.md). No rollback was required.

Reviewed staged script hashes: API helper `65d43bc4160d10c88eb01dda13ab233faf314d900359e95f75ed3b5d2c064dfd`; activation `0370b824aa47eee3d60a22035dccdb4e3b2477b2ed47a62cec5300bd10a8e95d`; rollback `85c627fb8af6f5d3d87e2658c2ad4849314bdbce8e9692697f404d7e4184e708`.

## SRE public verification

`node scripts/ops/verify-loading-host.mjs --base https://plusplus7.com --output output/deploy/20261107-loading-144402-dirty/hosting-verification.json` passed17 response checks with no errors:

- Actual preferred ALPN h2, HTTP/2 home200 and legacy HTTP/1.1 negotiation.
- Public home/blog/photos/lab/about/room/admin entry documents200; HTML/data revalidate with `no-cache`.
- Actual hashed cover/home/carriage-photo resources200 with one-year immutable caching. Current960AVIF28101bytes remains visible; no cover omission accepted.
- Mutable real media200 with `public, max-age=3600, must-revalidate`; actual JS gzip and Vary preserved.
- Anonymous session200 and map401, authenticated HTTPS session/map/releases200; all `private, no-store`. Authenticated session includes CSRF token; invalid empty map PUT without CSRF returns403 before mutation. Actual configured persistent map path was read before/after with ENOENT-only handling and remained unchanged.
- Conditional manifest request with its real ETag returns304 and `no-cache`.
- Public HTTPS article JSON bodies equal the previous static release for all36 articles, retaining97 inline image references and all11 photo metadata records.

Evidence retained in the stage: `activation.log`, `ROOT_NGINX_VERIFIED.json`, `content-comparison.json`, `public-content-verification.json`, `public-owner-verification.json`, `candidate-metadata.json`; hosting/revalidation reports are also copied to the local ignored deployment output directory. No cookie, password or signed URL is printed in reports.

## Performance and remaining browser acceptance

Final controlled five-sample acceptance passed: home390,685B/LCP1,484ms; room critical1,304,031B; direct frame3,452ms, SPA frame2,845ms, full room7,728ms, CLS0. Compared with the controlled baseline: home bytes−98.24%, room critical bytes−35.43%, home LCP−48.26%, direct frame−61.87%, SPA frame−74.94%, full room−47.44%. These controlled results are separate from real public network variance.

First live set (`output/performance/20261108/public-after/summary.json`) completed five attempts per scenario but is **not accepted**: cold/warm home and direct room succeeded5/5; SPA succeeded4/5, with attempt2 retaining incomplete console/album images and a240s deadline. The failed attempt did not retain complete network accounting; an empty aggregate failedRequests list does not mean every attempt transferred successfully.

Observed public medians: home LCP6,876ms, direct first frame15,363ms, direct full room72,980ms, SPA first-frame marker4,890ms (a first-frame marker can exist in an incomplete attempt). Public maximum home body388,823B and room critical body1,305,642B remain within size budgets. Captured successful protocols are h2; warm requests reused cached bodies with real304 revalidation and zero body bytes. Timings vary greatly, and some early samples overlapped functional checks; the overlap is recorded without asserting causality. The Singapore Google-network egress and unthrottled system routing were recorded; physical runner location/access technology remain unverified. These observations do not replace or apply the controlled timing gates.

Core public home/entry/return/phone, five-aspect room, lifecycle, held-map/opening retry, curated content and map checks passed in fresh runs. The complete public network-policy group remained unverified after intermittent incomplete readiness; isolated Save-Data flow passed. The current limitation is being corrected through the OpenSpec workflow before another controlled/public acceptance attempt. Do not mark the whole change complete from SRE hosting checks alone.

Read-only nginx inspection for2026-11-07 15:56–16:16UTC found1191 relevant responses, no404 and no unexpected5xx: only two503 responses were the exact deployment maintenance probes. Auth401/403 responses match verification; four499 responses correspond to closed in-flight async/scenery/data requests around16:05–16:06UTC. The error log had no entries in this window. Console/album paths showed repeated full200 responses and some200 responses with zero/partial body bytes; a200 header alone does not prove full transfer. Browser timeout/failure evidence is retained alongside fresh successful isolated checks. These logs alone cannot distinguish client cancellation from a network reset or establish the cause of a slow transfer. The supervised PID stayed19892 and direct session response was2.4ms. Raw sanitized inspection is retained as `production-log-inspection.json`.

Source review also identified a recovery limitation: `useInitialScene` catches a failed prop decode without retrying while its `ready` input stays true. A transient initial prop decode failure can therefore keep the current mount's readiness false; controls remain available, and a reload/remount recreates the work. This is not yet established as the cause of the incomplete public samples. Public acceptance is held on unclassified incomplete image/readiness failures together with this mount recovery limitation; the issue is not described as entirely external. No speculative production patch or rollback was performed during the exclusive measurement lane.

## Rollback commands

Application/static/publish-state rollback uses the same guarded exclusion:

```sh
ssh admin@plusplus7.com 'bash /var/www/cirno11/staging/20261107-loading-144402-dirty/ops/rollback-loading.sh'
```

It refuses pending publication, preserves persistent environment/media/map data, restores the complete previous app/static pointer and recorded publish state, and proves health before reopening ingress. If restoration cannot prove health, keep the guard and investigate.

If nginx rollback is needed, the authorized root operator runs:

```sh
sudo python3 /root/cirno11-ops/20261107-loading-144402-dirty/nginx-loading.py rollback \
  --source /etc/nginx/nginx.conf \
  --backup-dir /root/cirno11-ops/20261107-loading-144402-dirty/nginx-backup
```

This checks current/original hashes, validates a temporary original configuration, restores and reloads. Coordinate nginx rollback **after** application rollback because the latter requires the maintenance guard in the new configuration. Unrelated sites/global TLS/gzip/upload/proxy settings are preserved.
