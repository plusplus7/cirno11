# 2026-11-13 New Zealand carriage map correction

Status: deployed after the owner's explicit “上线” authorization. Standard Publish activated `/var/www/cirno11/releases/20261113-065020` at `2026-11-13T06:50:55.762Z` (14:50:55 +08:00). Previous release `/var/www/cirno11/releases/20261112-carriage-refresh-dirty` remains available and verified.

## Scope and effective map source

The November 12 refresh added the two New Zealand photographs to the room but retained the old map. Production `CarriageMapStore.read()` confirmed 17 placements, no trips, revision `d031bf45f59ca1adc797477bfb76a126f15a2a97b1f7272f39e0b989bc4b030d`, and no saved owner override.

The running authenticated, CSRF-protected API saved a merged map using that revision. It adds `aoraki-mount-cook`, label `新西兰·南岛·库克山地区`, coordinates `170.142, -43.595`, with photographic targets `1794325964341-3b42672d-af0` and `1794326066250-a4be427d-380`. This is a representative regional point, not camera GPS. All previous placements and trips were preserved exactly.

The effective source is now `/var/www/cirno11/owner/carriage-map.json`, revision `00a442d31993a5afd0ed1b4256b9c89f1f344a3305a67e21b03128ed9a7dd4d1`, with 18 placements and no trips. Future admin publishes read this persistent override. Production seed files and runtime source were not replaced; the repository seed separately contains the same association for installations without an override. No API/guestbook restart, dependency installation, nginx change or reload occurred.

## Actual operations and verification

SSH targeted `admin@plusplus7.com`. A scoped Node script was uploaded with `scp` and run from the existing app using `node --import tsx /tmp/cirno11-publish-new-zealand-20261113.mjs`. It backed up the effective map, original override absence and publish ledger; called authenticated `GET/PUT /api/carriage-map`; then called `POST /api/publish` and polled job `20261113-065020`. Credentials/session tokens remained in process memory and were not printed or persisted.

The normal Publish service ran `npm run build:static`, verified the candidate, and activated the immutable release. Local Node22 validation passed typecheck, targeted map tests, public-preview build/release verification, and the full 54-file / 462-test suite. Production `verifyRelease()` subsequently passed for both current and previous releases. The ledger reports `succeeded` and five retained verified releases.

All 36 article payloads remain byte-identical; all 12 photography rows and other manifest semantics match the previous release except normal build timestamps and `home.dateBasis` advancing from November 12 to November 13. The scene SHA256 remains `b8f84d1222fd5d3a2659492d7b88f84d201a0e96480696f9e3f5a818ca5c0a6b`. The public map preserves all 17 old points exactly and adds the new point and both targets.

Public HTTP returned 200 for `/`, `/blog`, `/photos`, `/lab`, `/lab/carriage`, the admin entry, scene/map JSON and unauthenticated session JSON. Protected map, releases and publish GET endpoints returned 401. API and guestbook units are active. Independent public Chromium acceptance at `2026-11-13T06:51:17.414Z` confirmed 18 wall pins, the expanded New Zealand point, both photographic viewers and actual decoding of both Azure originals, with no page errors. Screenshots were visually inspected by the main agent.

Evidence is retained under `output/deploy/20261113-new-zealand-map-dirty/`: production build log, effective-map before/after, preflight/report JSON, public HTTP report, browser JSON and wall/map screenshots. The first orchestration attempt stopped before map mutation because its backup parent did not exist; it resumed after creating the private parent. A post-activation comparison initially rejected the legitimate homepage date rollover; separate verification recorded this normal field and checked all remaining content. Neither event triggered another publish or rollback.

## Backup and guarded rollback

Private server backup: `/var/www/cirno11/owner/deploy-backups/20261113-new-zealand-map/`. Standard retention removed `20261110-160143` and `20261110-155637` from the active release list; both immutable releases were hard-linked into the private backup beforehand, along with a copy of the old ledger. No unique old release bytes were discarded.

The syntax-checked rollback script refuses a pending publish, a different active release or any subsequent map change. It restores the original map semantics through revision-checked API save and invokes normal release rollback:

```sh
ssh admin@plusplus7.com 'cd /var/www/cirno11/app && node --import tsx /var/www/cirno11/owner/deploy-backups/20261113-new-zealand-map/rollback-map.mjs'
```

Rollback was prepared, not executed. It retains a saved override containing the original map semantics rather than deleting that file, and does not overwrite the running service's publish ledger from a backup. No new performance measurement is claimed for this map-data-only correction.
