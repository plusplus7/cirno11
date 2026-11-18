# 2026-11-17 Server-persisted photo EXIF

Deployed following the owner's explicit “部署到线上” authorization. Active release: `/var/www/cirno11/releases/20261117-photo-exif-cache-dirty`, activated at `2026-11-17T09:31:26.512Z` (17:31:26 +08:00). Verified rollback release: `/var/www/cirno11/releases/20261117-photo-exif-v3-dirty`.

This replaces the earlier browser-extraction implementation. Builds extract and persist optional five-field captions; visitors render published `PhotoEntry.exif` without metadata Fetch or parser chunks. Ordinary original-image loading remains independent.

## Scope and production fidelity

This is a dirty-worktree deployment based on HEAD `e1eb8b85019c92560dcaff5d885655d4d9fc2629`. The candidate was copied from the actual live production app to `/var/www/cirno11/staging/20261117-photo-exif-cache-dirty/app-candidate`, preserving content, private environment/config, owner map and existing dependency symlinks. Only these eight source paths were installed:

- New `src/server/media/photoExifService.ts`, `src/shared/photoExif.ts`, `scripts/lib/photoExif.ts`.
- `src/shared/types.ts` and the single optional-EXIF validation line in `src/shared/validation.ts`.
- `scripts/generate-public-data.ts`, `scripts/build-public-preview.ts`, `src/client/public/pages/Photos.tsx`.

The obsolete browser modules `src/client/public/photos/photoExif.ts` and `usePhotoExif.ts` were backed up and removed. The previous lazy Photos route/fallback, modal CSS, package/lockfile and independently installed exifr dependency were preserved. No unrelated dirty changes, stale local generated data or local dist were overlaid. Overlay archive SHA256: `19ba644eb3aeaeace6b752673071107fc69473741adbe64cca1e498455d0e754`.

The production build contains **37 articles and 12 photos**. All 37 article payloads remain byte-identical. Manifest semantics differ only by optional `exif` and build timestamp; dateBasis remains November 17. Sitemap, robots, search index, public map/scene and CSS bytes are unchanged. Atom differs only by root build timestamp; all 37 entries and author/discovery metadata are preserved. All 25 production media files remain byte-identical. Owner map SHA256 remains `1a1048f27d5fb4e221918e0d8686e0daed1f1cea3d7505ef5bf486e056669944`.

## Persistent cache and real backfill

Actual `LOCAL_MEDIA_ROOT` is `/var/www/cirno11/media`. No environment override was needed. The new cache is `/var/www/cirno11/photo-exif-cache`, outside nginx current/media roots and immutable releases, owned by admin (UID1000), directory 0700. Each of its 12 JSON files is admin-owned 0600, named by SHA256 and contains exactly version plus caption/null. Checks found no raw URL, SAS or GPS fields in cache JSON. `PHOTO_EXIF_REFRESH` is not enabled in the live API environment and was not written to `.env` or the unit.

Real production originals produced **11 captions: six local originals and five Azure JPEGs**, plus **one valid-empty Azure PNG** (`1785488133451-2dd3635c-20e`). For example:

- Local 神女峰: `NIKON Z 8 · 125mm · f/6.3 · 1/25s · ISO 250`.
- Azure The Footstool: `NIKON Z 8 · 86mm · f/6.3 · 1/400s · ISO 64`.
- Azure 纳木那尼峰 JPEG: `NIKON Z 8 · 97mm · f/6.3 · 1/100s · ISO 500`.

Two independent candidate Node/tsx processes invoked the real common build helper/service with all remote Fetch blocked and local prefix reads counted. Each returned the exact published photo metadata with **remoteRequests=0 and localPrefixReads=0**, reusing all 12 disk entries including empty. After activation, the actual live app helper passed the same blocked-Fetch check with identical metrics. Cache files remain private and are preserved through rollback. Future content publishing uses these installed scripts and the same persistent cache.

## Commands and verification

Preflight used `admin@plusplus7.com`; preparation/activation used existing `root@plusplus7.com` access. Runtime is Node 22.23.4. Approximately1.1GiB disk remained available. Source/media/environment fingerprints were taken before candidate construction; existing physical dependency targets were never installed into or modified.

1. Upload the exact allowlisted overlay; verify archive SHA256. Copy the actual app with dependency symlinks preserved. Back up original source, removed modules and publish ledger under `/var/lib/cirno11-deploy/20261117-photo-exif-cache-dirty/backup/`. Guard 540 original source/content/env files, original app dist, API unit, guestbook PID, dependency links/exifr bytes, owner map and all media.
2. `python3 /var/www/cirno11/staging/20261117-photo-exif-cache-dirty/guards-and-cache.py` prepares the private persistent cache and records its owner/mode.
3. In the candidate: `runuser -u admin -- env PATH=/var/www/cirno11/node-v22.12.0-linux-x64/bin:/usr/bin:/bin NODE_OPTIONS=--max-old-space-size=384 npm run build:static`. Production-content build and `verifyRelease()` pass at **269550 raw initial-JS bytes**, below the unchanged 270000 gate: `lib-react.8d7c69c7.js` 189070 + `index.260beca2.js` 80480. No budget was relaxed.
4. Run content/cache comparisons and the two independent `warm-cache.mjs` processes; validate cache ownership, 0600 files, hash filenames and no raw source identifiers. Copy candidate dist to the new immutable release and verify both new and rollback releases.
5. Syntax-check the guarded transaction and preserve it outside app/staging at `/var/lib/cirno11-deploy/20261117-photo-exif-cache-dirty/transaction.py`, SHA256 `e81fd74eb058d7e5ba14344beb5c235c6935a27daa48f8a62927e07fa23e6563`.
6. Execute `ssh root@plusplus7.com 'python3 /var/lib/cirno11-deploy/20261117-photo-exif-cache-dirty/transaction.py activate'`. It rechecks all guards before and after stopping only the API, installs eight paths/removes two modules, synchronizes live app dist, updates current/ledger, restarts API and probes loopback. Exactly ten source paths change; ledger retains eight release records. Generated candidate source artifacts are not overlaid.
7. Active release verification passes. Postguards confirm 541 source files, 173 dist files, 82 existing exifr files, all media, env/config/map/ledger and dependency links. API and guestbook are active; guestbook PID957 is unchanged. `warm-live.mjs` proves live owner publishing can reuse cache without source reads. Public HTTP script passes 21 expected-status requests for routes/assets/current article/map/feed/session/protected API401s/media, and confirms 37/12 with 11 stored captions. nginx root/alias inspection confirms the private cache has no static mapping. No nginx reload, Azure/CORS change, guestbook restart, dependency install or artifact cleanup occurred.

Fresh local typecheck, formatting, 59-file/502-test validation and strict OpenSpec validation passed; the local complete preview also passed release verification. Local test logs: `output/photo-exif-server-deploy-{tests,typecheck,format}.log`.

Independent public acceptance used `scripts/qa-photo-exif-live.mjs` with normal TLS and actual deployed code/manifest, without injected code or mocked responses. Before deployment it failed because the manifest lacked server-persisted EXIF. After deployment it opens, reloads and reopens Azure photo `1794326066250-a4be427d-380`, displays the expected 86mm caption and records `metadataRequests: []`. Evidence: `output/photo-exif-server-public-{before,after}.log` and `output/photo-exif-persisted/live-result.json`. This verifies published caption behavior and absence of visitor metadata Fetch; it makes no new full-original-image decode or global performance claim.

Private deployment reports/scripts are in `output/deploy/20261117-photo-exif-cache-dirty/`: preparation, production build, candidate/content/cache verification, immutable release verification, transaction, activation, postguards, live warm-cache, public HTTP and preservation reports. Prior deployments and their failure/limitations evidence remain retained.

## Guarded rollback

```sh
ssh root@plusplus7.com 'python3 /var/lib/cirno11-deploy/20261117-photo-exif-cache-dirty/transaction.py rollback'
```

The script refuses a pending/newer publish or changed source/content/env/dist/current/ledger, media/map, unit/guestbook, dependency bytes/links or cache ownership/modes. When guards match it stops only the API, restores the original eight-path state and both deleted browser modules, restores original dist/ledger/current to `20261117-photo-exif-v3-dirty`, then restarts/probes API. It leaves `/var/www/cirno11/photo-exif-cache` and existing shared dependencies intact; the old implementation ignores the cache. Releases and diagnostics are retained. Rollback was prepared and syntax-checked, not executed. No commit or archive was performed.
