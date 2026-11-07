# 2026-11-08 Initial carriage image recovery correction

**Status: deployed and accepted.** Controlled gates, required public functional checks, hosting/auth/content checks and all25 exclusive public measurement cases passed. Public timing variance and one additional unverified fault-injection case are retained below. Active release is `20261108-loading-recovery-002412-dirty`. The [previous deployment record](DEPLOY_2026-11-07_LOADING.md) retains the first public set's incomplete image/readiness results; those reports were not overwritten.

## Release and source

- Release ID: `20261108-loading-recovery-002412-dirty`.
- Retained operation stage: `/var/www/cirno11/staging/20261108-loading-recovery-002412-dirty/`; candidate app was moved to active `/var/www/cirno11/app` at cutover.
- Active static release: `/var/www/cirno11/releases/20261108-loading-recovery-002412-dirty` (active through `/var/www/cirno11/current`).
- Complete app rollback: `/var/www/cirno11/app-before-20261108-loading-recovery-002412-dirty` (complete previous app preserved).
- Previous static rollback: `/var/www/cirno11/releases/20261107-loading-144402-dirty`.
- Source patch archive SHA256: `c67aa6591ad4a1f8bf8a54fa6842ce06b7b5ab9654d3ff4e59594f1ebd074de1`.
- Three runtime file hashes: Carriage.tsx `5538ac1afaf4add5dda595265810f91452236737746a948fc2c2b1ee6b36c8aa`; useDecorativeAssets.ts `c8f73a8b5546c3fe1cb7388d20ee2769a0c58f9d98601107599c7f3b4f7011a4`; SceneObject.tsx `e15ae2394dc663a4f6b77ebae04bba32ed63af0d58ff15924147758d45f19895`. All match local and target server.

The correction adds explicit recovery for failed initially visible prop images and keeps real photo pixels available through the genuine thumbnail fallback. It does not count a failed presentation as ready. Main-agent TDD checks covered console abort/retry and real-photo fallback, and independent review cleared important findings before staging.

## Actual staging verification

Copied the current complete app, server-held genuine cover cache, production environment and exact locked toolchain privately on-server. No local private cache, frozen benchmark build or generated fixture was uploaded. Overlaid the source patch and ran `npm run check`, remote Vitest excluding the six Chromium-dependent observer cases,11 nginx Python tests,3 hosting Node tests and six Linux maintenance tests (only disposable child processes signalled). Remote Vitest passed286/286; the complete local suite passed292 according to main-agent acceptance evidence. Chromium is absent on the production host, so the six browser observer cases are not claimed as remotely passing.

Ran full **`npm run build:static`**, including genuine configured production data generation, rsbuild and route documents; then `verifyRelease`. The actual generated site-data and public manifest are deeply identical with one prepared cover. This specifically avoids the invalid local plain-rsbuild artifact which reused unprepared source data. Server build outputs: `index.129621d7.js`, room `913.7a8dacab.js`. Their exact public metadata can differ from frozen-preview output because production uses genuine source derivatives.

Compared against the live optimized release: all36 article HTML bodies and97 inline references retained,11 photo metadata records identical, hero/post/source-cover/map metadata unchanged,10 map points and25 scene objects. The genuine960px AVIF remains28,101bytes at `/generated/covers/bc9959cd3ee837bf8dd2-960.avif`.

During staging, the candidate API listened only at127.0.0.1:4010 and used a **private clone** of publish state under `stage/probe-releases/.publish/`, supplied through `RELEASES_ROOT` only for the probe process. Candidate startup therefore could not restore/rewrite the live PublishService state. Production `.env` remained unchanged; the active supervised app uses the actual shared production state. Read-only probes passed: session200, anonymous map401, authenticated map200 with10placements/0trips, releases200 with the current live optimized release ID. No production fixture or content write was created.

## Operation boundaries and configuration

The activation and rollback transactions derive from the already reviewed scripts; only release/baseline/acceptance IDs changed. They use the existing verified API503/drain/STOP/no-pending exclusion and retain the guard until service health, owner reads and loopback binding pass. New app/state backups were taken while writes were excluded. Only old hashed static files may carry forward without overwriting; old generated/data/media trees do not.

The applied nginx configuration remains SHA256 `4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299`. This application correction needs no additional root apply or reload. Main accepted the correction after all controlled v6b gates, local tests/build, real target build/probes and independent review passed. Fresh source/operation hashes, actual config hash and h2/home200 were checked before readiness/config markers were created; the guarded transaction then activated the release without a new root apply or nginx reload.

Local operation files: `output/deploy/20261108-loading-recovery-002412-dirty/{prepare-stage.sh,build-stage.sh,activate.sh,rollback-app.sh,compare.mjs}`; staged guarded transactions are under `stage/ops/`. Acceptance was recorded before activation, and fresh public verification subsequently completed. The original unsuccessful public set remains intact.


## Executed activation and post-cutover SRE acceptance

Executed `bash /var/www/cirno11/staging/20261108-loading-recovery-002412-dirty/ops/activate-loading.sh` through SSH after main-agent authorization. The reviewed guard excluded public API ingress, drained existing upstream sockets, STOPped old PID19892 and rejected pending publication before backups. It verified real candidate/rollback content, created immutable release metadata, stopped the isolated4010 probe, preserved the old complete app, switched app/static/publish state and let systemd restart the new process. Metadata timestamp is2026-11-07T16:36:49.454Z /2026-11-08 00:36:49.454Asia/Shanghai; successful cutover/health followed immediately.

Current supervised API PID21215 listens only at127.0.0.1:4000;4010 and the maintenance flag are absent. Publish ledger is succeeded with the new release ID, while backup ledger records `20261107-loading-144402-dirty`. Environment bytes compare identical with the previous full app backup. Persistent media/map data were preserved. No rollback was required.

Activation script SHA256 `a064e57284a1d58ed4525efd51214efb95f4624d008ff5cb959d44c344af6c89`; rollback script `7a89aa093be45a602edc59cd0b7228107fd04d602e433a1404bb8c647462da7f`; shared API guard `65d43bc4160d10c88eb01dda13ab233faf314d900359e95f75ed3b5d2c064dfd`.

Post-cutover `verify-loading-host.mjs` passed17 response checks with no errors: actual h2/home200 and HTTP/1.1 compatibility, public route/assets/media status, correct cache policies and gzip/Vary. Public HTTPS owner/session/map/release checks passed with `private, no-store`; anonymous map401, authenticated map200 with10placements/0trips, new active release ID, authenticated CSRF token and missing-CSRF invalid map PUT403. Actual configured persistent map path was unchanged before/after the checks; no production fixture was written.

Public article JSON retains all36 exact HTML bodies/97 inline references and all11 photo metadata records compared with the prior optimized release. Actual public source bundles were compared byte-for-byte to the active release:

- `index.129621d7.js`:80,052bytes, SHA256 `79b08a3ea60e1258c4bf827da0acbea0e3ef0c63b513146624039c3c2e07cba0`.
- `913.7a8dacab.js`:77,504bytes, SHA256 `4319fb72f0e07500fa7c44077a883f65fe92ee78ad9a0b5f5450749f815d65e4`.

Final SRE evidence is retained in stage/local ignored output: `activation.log`, `candidate-metadata.json`, `content-comparison.json`, `public-content-verification.json`, `public-owner-verification.json`, `hosting-verification.json`. After these checks SRE stopped all network probes to leave the public benchmark lane exclusive.

## Controlled and public acceptance

Correctly rebuilt lossless-preview v6b passed five runs of every scenario, all strict gates and genuine cover/photo/map/fidelity checks: home390,683B/LCP1,468ms; room critical1,304,224B; direct first frame3,457.3ms, SPA2,850.3ms, full room7,733.5ms, CLS0. Local full suite292, typecheck/build and independent review passed. The earlier plain-rsbuild v6 artifact had stale generated data and was discarded as acceptance evidence; it was never deployed.

The fresh exclusive public V2 series targeted this exact release, with no proxy, substitutions, fixture replay, browser network/CPU emulation or overlapping SRE probes. `output/performance/20261108/public-after-v2/summary.json` records25/25 successful cases: five each of cold home, warm home, cold direct room, warm direct room and SPA entry. Every public gate is true, with no failed attempts/requests, unresolved body sizes or missing content. All recorded protocols are h2; all10 warm observations transfer zero response-body bytes with actual304 revalidation/cache reuse. Payload byte accounting is distinct from the retained CDP HTTP/2 frame counters.

| Metric | Controlled baseline | Final controlled v6b | Actual public V2 |
|---|---:|---:|---:|
| Maximum cold-home bodies |22,141,067B|390,683B|388,327B|
| Maximum critical-room bodies |2,019,428B|1,304,224B|1,304,213B|
| Home LCP median |2,868ms|1,468ms|5,252ms|
| Direct first-frame median |9,053.7ms|3,457.3ms|9,203.5ms|
| SPA first-frame median |11,354.6ms|2,850.3ms|4,360.3ms|
| Full initial-room median |14,703.8ms|7,733.5ms|14,336.1ms|
| Maximum CLS |0|0|0|

Public timings are observational and remain variable: direct V2 attempt1 took94,432.6ms to full readiness and is retained, despite the14,336.1ms median. The unthrottled runner used Singapore Google-network egress; physical runner location/access technology were unverified. Controlled timing budgets are applied only to the fixed controlled profile. Historical live baseline samples are smaller and use different room markers, so no five-run live improvement claim is invented. The unsuccessful public V1 set and invalid local plain-rsbuild artifact remain separate, unchanged evidence.

Public Chrome checks passed home motion/hover/focus/entry/Back/mobile/isolation, room layout at five aspect ratios and internal reader/physical home exit/restored scrolling, plus opening/prop failure retry, genuine-photo fallback and held-map readiness. Save-Data/2g prefetch/decorative suppression and mobile guidance passed. `public-browser-verification.json` captured those checks before the later performance set; its then-pending performance item is resolved by V2.

One additional public deferred-snow fault-injection case remains **unverified**: that attempt did not reach initial readiness within its90s functional deadline, before the snow fault assertion could run. It is not reported as a pass or diagnosed as a specific network cause. The complete local policy suite passed, and all mandatory public regressions plus the independent25-case normal public set passed. This retained supplementary limitation does not change the accepted controlled gates or the complete public measurement result. No further production mutation or network probe was performed to finalize this record.

## Application rollback

```sh
ssh admin@plusplus7.com 'bash /var/www/cirno11/staging/20261108-loading-recovery-002412-dirty/ops/rollback-loading.sh'
```

This restores the prior optimized app/static/publish state under the same verified ingress/drain/process exclusion. It retains current HTTP/2/cache configuration; no new nginx change was made for this correction. Full optimization rollback beyond that baseline requires the earlier deployment's app rollback followed by its authorized root configuration rollback, in that order. Retain the recorded rollback backups under the normal release-retention policy.
