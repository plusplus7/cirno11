# 2026-11-08 Private traffic diagnostics API and admin UI

Status: deployed; actual HTTP/API acceptance passed. Active release is `20261108-traffic-api-152658-dirty`. Final observation: `2026-11-08T15:33:46.547905+00:00`. The user authorized continuing the deployment. The main agent and an independent reviewer accepted the actual production diff, candidate evidence and maintenance/rollback scripts before activation.

## Source and candidate

The private stage `/var/www/cirno11/staging/20261108-traffic-api-152658-dirty` copied the actual active production app, then applied exactly eight runtime files and five validation files. Four existing production source files were compared against actual production bytes; their diffs contained only diagnostics additions. Map/carriage source, content, media, dependencies and toolchain were retained from production. Local HEAD `3169bf09db92ac9d720c7e6e7462c8e657488e47` identifies the workspace baseline, not the complete deployed source.

Overlay archive SHA256: `f8243cc67d0b2ea3b63e7d1161bcbab0eba1c3ef1bdd32170e58ae6ab4e28a97`. `production-baseline-manifest.json` records all overlay and production-before hashes. The environment changed only by appending `TRAFFIC_DIAGNOSTICS_ROOT=/var/www/cirno11/owner/traffic`; secret values were not printed or copied into this record. No local fallback content or generated cache was uploaded.

Target checks passed: `npm run check`, 342/342 Vitest cases, actual production `npm run build:static`, `verifyRelease`, source-scope verification and content comparison. The two Chromium-backed test files were excluded on the target because Chromium is unavailable. Source changes were limited to the 13 scoped files plus build-generated site data; package and lockfile bytes remained unchanged.

Content comparison retained all 36 article HTML bodies, 97 inline image references, 11 photo records, all post metadata including `coverImage`, hero metadata and all 27 generated-asset hashes. The genuine 960px AVIF article cover remains 28,101 bytes. The complete 17-point labeled map deep-equals the previous release, retaining 20 references, 14 overview groups and 25 scene objects.

The isolated loopback API at 4010 used a private publish-ledger clone and private current pointer. Anonymous/expired diagnostic reads returned 401 with `private, no-store`; authenticated reads returned the explicit missing-report state. The map retained 17 labeled points and zero trips. The live ledger hash remained unchanged by the probe.

## Actual activation and public acceptance

Executed over authorized admin SSH:

```sh
bash /var/www/cirno11/staging/20261108-traffic-api-152658-dirty/ops/activate-loading.sh
```

The reused maintenance transaction proved public API exclusion, drained sockets, stopped verified old PID 25194 and rejected pending publication. Under exclusion it rechecked the production source baseline, environment, content/map comparison and disk before switching app/current/publish state. It preserved the complete previous app and ledger, stopped the candidate probe and allowed systemd to restart the API. Health and loopback binding passed before ingress reopened.

The app deployment did not change nginx or root diagnostics files. The previously installed nginx SHA256 remained `5ebf8c1a235f2d111bd70c229eb5c3fca782f6e3bad350388b29b15f28957778`.

Actual public checks passed:

- Home, Blog, Photos, Lab, carriage and admin entry returned 200; session returned 200.
- Anonymous/expired diagnostics returned 401 with `private, no-store`; authenticated diagnostics returned 200 with `availability: missing` and no snapshot.
- Owner publish state identified the new release. The complete public map, all 36 article payloads and 11 photo metadata records matched the verified release.
- Three entry resources matched release bytes; a real `/media/` image returned 200. Owner snapshot/status paths did not expose JSON artifacts.
- All 17 hosting checks passed, including actual HTTP/2 200, HTTP/1.1 compatibility, cache behavior, gzip and Vary.

Actual public browser acceptance could not run: browser/native-window access was unavailable to the main agent. This release has actual HTTP/API evidence and prior local UI QA; owner inspection of the real admin panel remains outstanding. HTTP checks are not presented as browser acceptance.

## Final state and rollback

- `current` → `/var/www/cirno11/releases/20261108-traffic-api-152658-dirty`.
- API PID 27065 listens only on `127.0.0.1:4000`; port 4010 and the maintenance flag are absent.
- Diagnostics service is inactive; timer is inactive and disabled. The agent performed no analyzer run, timer enablement, production root command or fault injection.
- Final free disk: 900,538,368 bytes, above the 512 MiB gate. No unrelated files, content, media or old releases were deleted.
- Previous complete app: `/var/www/cirno11/app-before-20261108-traffic-api-152658-dirty`.
- Previous static: `/var/www/cirno11/releases/20261108-map-labels-123311-dirty`.
- Protected ledger/pointer backup: `/var/www/cirno11/backups/20261108-traffic-api-152658-dirty`.

```sh
ssh admin@plusplus7.com 'bash /var/www/cirno11/staging/20261108-traffic-api-152658-dirty/ops/rollback-loading.sh'
```

Rollback uses the same maintenance/drain/no-pending exclusion and restores app/current/publish state. Failed-activation recovery and manual rollback retain new static assets beside previous static assets for open tabs, without overwriting previous HTML/data/generated bytes. Persistent owner/media data and root diagnostics configuration are outside this app rollback.

Activation SHA256: `47ad06496f5ad86c92a6083310c8dbf1043edbc288b1f2b6649c6a2be5025286`. Rollback SHA256: `8c4cdb96184e23c389b1c078c2f9af2d3397bcdc68a6c515ed59cdc6cf4ae52b`. Reused maintenance helper SHA256: `65d43bc4160d10c88eb01dda13ab233faf314d900359e95f75ed3b5d2c064dfd`.

Evidence is retained in the remote stage and local ignored `output/deploy/20261108-traffic-post-root/`: baseline/patch manifests, build/tests, source/content comparisons, candidate/public API checks, hosting checks, activation log and final state. Actual resource-limit execution and any later timer activation remain separate owner-root work; this API/UI deployment does not assert runtime acceptance.

## Follow-up: first actual report

On 2026-11-09 at 00:23 Asia/Shanghai the owner ran the original bounded unit successfully: 4.538 seconds, aggregate RAM+swap peak23,990,272 bytes within134,217,728,CPU quota0.25,input21,729/output8,016/workspace8,288 bytes. Guard/source/lock checks passed. SRE independently matched the disk/status/API generation and summary111requests/12approximate visitors/623,896recorded bytes/4errors; authenticated ready200,anonymous/expired401,allno-store. The owner confirmed the real admin panel displays normally. This is owner browser acceptance, not agent browser automation. Service exited normally and timer remained disabled; production rotation and hourly activation are the final operator steps. Evidence: `output/deploy/20261108-traffic-trial/post-success-readonly.json` and the root handoff in `TRAFFIC_ROOT_OPERATOR.md`.

## Follow-up: rotation and hourly activation

The owner completed the guarded finish entry on2026-11-09. SRE independently verified dedicated gzipvalid/adminreadable with121,761logical bytes equal to the pre-rotation log,newactive inode/readability,unchanged collection marker,and timerenabled/active/waiting. First schedule is2026-11-09 11:00:01Asia/Shanghai;LastTrigger is empty. No automatic execution is claimed yet. Public routes/auth remain healthy;latest report is still the00:23 manualrun and correctly stale until a future successful refresh. Evidence:output/deploy/20261108-traffic-trial/post-finish-readonly.json. TheAPI release and app rollback targets above are unchanged.

## Follow-up: first natural hourly refresh confirmed

Read-only SRE verification on2026-11-09 confirmed timerLastTrigger11:00:30Asia/Shanghai,service success/exit0 and report generated11:00:31. Journal/attempt invocation and all3 artifact generations match. Guard aggregatepeak24,891,392bytes within128MiB withCPU25%;newreport472requests/109approxvisitors/9errors;ownerAPIready/nonstale matches disk. Nextschedule12:00:29;timerremainsenabled/active/waiting. No agent manual trigger or writes. Evidence:output/deploy/20261108-traffic-trial/first-scheduled-run-readonly.json.
