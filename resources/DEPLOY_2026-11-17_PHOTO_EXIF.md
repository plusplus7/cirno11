# 2026-11-17 Photo modal EXIF

Status: deployed at `2026-11-17T08:37:50.468Z` (16:37:50 +08:00). Active release is `/var/www/cirno11/releases/20261117-photo-exif-v3-dirty`. Owner explicitly authorized deployment with “上线吧”. Target: `plusplus7.com`, `/var/www/cirno11`. Dirty source baseline HEAD `e1eb8b85019c92560dcaff5d885655d4d9fc2629`.

## Scope and source fidelity

The isolated candidate `/var/www/cirno11/staging/20261117-photo-exif-dirty/app-candidate` was copied from the actual running production application. It preserves production content, configuration, `.env`, private owner map and the existing dependency symlink farm. Only seven source/package paths are overlaid:

- `src/client/App.tsx`: load the gallery route asynchronously, preserving the existing initial-JavaScript budget.
- `src/client/public/pages/Photos.tsx`.
- New `src/client/public/photos/photoExif.ts` and `usePhotoExif.ts`.
- `src/client/styles/public.css`: only the photo-modal block differs from the live baseline.
- `package.json` and `package-lock.json`: exact runtime `exifr@7.1.3`, explicit existing development `esbuild@0.27.7`; the existing esbuild lock registry URL uses the public registry without changing its version/integrity.

Final seven-file overlay SHA256: `f77ffb4d919c1add3169479e5ef34ca0556cdbd4c0f57ff6a44d7c271438495e`. Unrelated dirty changes and stale local dist/generated data are excluded. No backend logic, Azure/CORS, nginx or guestbook configuration changes are included.

Production-content build contains **37 articles and 12 photos**. All 37 article payloads are byte-identical to the previous active release. Manifest semantics match except normal `generatedAt` and November 16→17 `home.dateBasis` rollover. Public map/scene bytes are unchanged. Owner map SHA256 remains `1a1048f27d5fb4e221918e0d8686e0daed1f1cea3d7505ef5bf486e056669944`. Atom remains 37 entries with author and canonical self link. Generated candidate source artifacts are not copied into live source; live app dist is synchronized to the verified release.

## Operations and verification

SSH preflight used `admin@plusplus7.com`; preparation and guarded transaction use the existing `root@plusplus7.com` access. Actual runtime Node22.23.4; both API/guestbook active; approximately1.2GiB available before staging.

Actual commands and evidence:

1. Copy the actual app with symlinks preserved; fingerprint538 original source/content/env files, publish ledger, current pointer and owner map. Additionally guard172 original app-dist files, API unit SHA256 and guestbook PID. Back up original overlay paths and ledger under `/var/lib/cirno11-deploy/20261117-photo-exif-dirty/backup`.
2. Download the pure-JavaScript exifr registry archive independently and verify its SHA512 against the lockfile. Extract only path-safe regular/directory members into isolated staging; add a candidate-only symlink. No `npm install`/`npm ci` mutates the existing physical dependency targets.
3. Run production-content `runuser -u admin -- env PATH=/var/www/cirno11/node-v22.12.0-linux-x64/bin:/usr/bin:/bin NODE_OPTIONS=--max-old-space-size=384 npm run build:static` in the candidate.
4. First candidate build was rejected by `verifyRelease()` at270646 bytes: React189070 + application81576,646 bytes over the unchanged270000 gate. Its logs remain preserved. The main implementer added the scoped gallery async boundary; rebuilt candidate passes at**268841 bytes**: `lib-react.8d7c69c7.js`189070 + `index.ec4066e1.js`79771. No budget was relaxed.
5. The independent review added a readable alert/reload fallback for a failed gallery chunk, following existing route behavior. Final V3 rebuild passes at **269023 bytes**: React189070 + `index.d459b7b6.js`79953,977 bytes below the unchanged gate. V2 remains separately retained. An early V3 verification ran while generation was still underway and inspected old V2 dist; it is explicitly saved as `candidate-verify-v3-in-progress-old-dist.log` and excluded from final acceptance. The final V3 verification ran after the build process exited0.
6. Run `verifyRelease()` on candidate dist, copied immutable new release and previous release; compare all production content/map/feed. All pass. Prepare and syntax-check the guarded transaction, SHA256 `80c7f6c6d6f8af9c0f0723a7bb284580b42023316fd8f7aae27335693ec7f9b8`.

7. Execute `ssh root@plusplus7.com 'python3 /var/lib/cirno11-deploy/20261117-photo-exif-dirty/transaction.py activate'`. All guards pass; exactly seven source/package paths change, API loopback health succeeds, ledger retains seven release records, and current switches to final V3.
8. Re-run active `verifyRelease()`, source/dist/env/map/ledger/dependency guards and service checks. Both API/guestbook are active; guestbook PID957 is unchanged;540 source files,174 dist files and82 independent exifr files match post-activation guards. Owner app resolves the exifr parser and existing esbuild0.27.7. An initial native-Node dependency diagnostic assumed a named CommonJS export; the corrected default-or-named resolution check passes. This diagnostic did not modify code or dependencies.
9. `python3 output/deploy/20261117-photo-exif-dirty/public-http.py` passes21 expected-status requests: home/blog/photos/Lab/about/experiments/admin entry, active JS/CSS, current article, map/scene, Atom37 entries, unauthenticated session JSON, protected API401s and real media thumbnail HEAD200. Disk remains approximately1.1GiB available. No release/artifact cleanup, nginx changes/reload, guestbook restart or cloud configuration changes occurred.

Private local evidence: `output/deploy/20261117-photo-exif-dirty/`, including failed-v1/passing-v2 build/verification logs, overlay manifests, transaction and content reports. Local implementation tests and browser evidence are linked in the change's implementation evidence. Independent public Chromium acceptance at `https://plusplus7.com/photos` passed with actual deployed code, normal CORS/TLS and no injection or response mocks. Azure sample 纳木那尼峰 (`1785487874588-100c266d-9c0`) shows `NIKON Z 8 · 97mm · f/6.3 · 1/100s · ISO 500`. One `Range: bytes=0-262143` metadata request occurs; reopening reuses the cache. Metadata font is smaller than title, and desktop/mobile layouts have no horizontal overflow. Evidence: `output/deploy/photo-exif-public/{after-deploy.log,result.json,desktop.png,mobile.png}`. These first screenshots were captured before the full original finished decoding and establish caption/layout behavior, not completed original-image visual acceptance. The separate decode-focused observation timed out after45 seconds waiting for the full Azure original (`complete` and positive `naturalWidth`), retained in `after-deploy-decoded.log`. Completed full-original public visual acceptance is therefore unverified; successful bounded metadata reading does not imply completion of that independent full image request. This functional verification is not a new global performance measurement.

## Guarded rollback

Previous verified release: `/var/www/cirno11/releases/20261116-rss-home-icons-dirty`. Active immutable release: `/var/www/cirno11/releases/20261117-photo-exif-v3-dirty`. The verified inactive V2 candidate `/var/www/cirno11/releases/20261117-photo-exif-dirty` is retained without modifying its bytes.

The activation transaction rechecks source/content/env, app dist, dependency listing, unit, guestbook process, map, ledger and current pointer before and after stopping only the API. It installs exifr into independent persistent `/var/www/cirno11/dependencies/exifr-7.1.3`, adds only its live dependency symlink, installs the seven source paths, synchronizes app dist, updates ledger/current and restarts/probes API. Existing physical dependency targets remain untouched; preserve their original backup directory and the new persistent dependency directory for future owner publishing.

Rollback refuses a newer/pending publish, changed source/content/env/dist/dependencies/unit/guestbook/map/current/ledger or changed exifr module bytes. When guards match, it stops only the API, removes the added exifr symlink, restores original source/dist/ledger/current and restarts/probes API. Retained releases and dependency artifacts are not deleted.

```sh
ssh root@plusplus7.com 'python3 /var/lib/cirno11-deploy/20261117-photo-exif-dirty/transaction.py rollback'
```

Rollback is prepared and syntax-checked, not executed. No cleanup, nginx reload or guestbook restart is required.
