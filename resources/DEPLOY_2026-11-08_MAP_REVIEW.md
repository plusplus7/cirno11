# 2026-11-08 Owner-confirmed travel map

Status: deployed and verified. Active static release: `20261108-map-review-120951-dirty`; deployment metadata timestamp `2026-11-08T12:13:19.706Z` (20:13:19.706 Asia/Shanghai). User explicitly requested deployment after confirming all 47 article/photo decisions in [LOCATION_REVIEW.md](LOCATION_REVIEW.md).

## Source and scope

The candidate was copied from the actual active production app, then overlaid with exactly four files from the dirty local worktree:

- `src/shared/carriage.ts`: overview groups require a great-circle distance of at most 100 km from the representative pin, preventing Yunnan/Tibet and France/Turkey merges.
- `config/carriage-placements.json`: 17 points / 20 references for all 11 photos and six articles. The remaining 30 articles stay unmarked. Multiple stops share their existing article slug. Meili uses the confirmed Feilai viewpoint; Yubeng, Kangding, Wacken, Seattle, Hangzhou, Chengdu and Changsha are added.
- `tests/carriage.test.ts` and `tests/carriageLocations.test.ts`: geographic grouping and approved mapping regressions.

Local HEAD was `3169bf09db92ac9d720c7e6e7462c8e657488e47`, but this release is **not that entire commit**: production does not have the reading-radio feature, and that unrelated feature was not introduced. Source comparison proved only those four source/config/test files plus the build-generated manifest differed from the previous production app. `.env` bytes and the locked toolchain were retained on-server; no local private cache or fallback-content build was uploaded.

Source patch archive SHA256: `e40f712a0f2341b19d146213cef3cc152eae09669be0ff4fc2b7e637e2a6f733`.

Runtime source hashes:

- `src/shared/carriage.ts`: `8834fc5b09b3a9e9a42c3dbf22f455183a88ab58eff65b927595fba3b9ee3dcf`.
- `config/carriage-placements.json`: `718791fe3c43cebe1e6104da1e38607475e4d695ec6e3a32bdcb18a343afdf02`.

## Persistent map and genuine content

Production config points `CARRIAGE_MAP_PATH` at `/var/www/cirno11/owner/carriage-map.json`. This saved override did **not exist**, and the actual owner API initially resolved ten seed placements and zero trips. No owner map was overwritten or fabricated. The absence of an override was checked again under API exclusion immediately before cutover. The new active app seeds now resolve 17 placements / zero trips in authenticated owner reads and future ordinary builds; a later owner save will naturally persist the current reviewed map.

The candidate used the actual production content provider and existing server-held media/cover cache through full `npm run build:static`, followed by `verifyRelease`. Comparison against the previous release preserved all 36 exact article HTML bodies, 97 inline image references, 11 photo metadata records, hero metadata, ordinary post metadata and source cover references. The genuine 960px AVIF cover remains 28,101 bytes. The scene retains 25 objects. Only the intended map data changed.

## Validation

- Local acceptance: typecheck, 306 tests, static build and release verifier passed, as recorded in the location review.
- Target candidate: `npm run check`; 293/293 Vitest cases excluding `loadingObserver.test.mjs`; 11 nginx Python tests; three hosting Node tests; six Linux API-maintenance tests; actual production static build; release verifier; content/source comparison all passed. Chromium is unavailable on the target host, so its six browser observer cases were not claimed as remotely passing.
- Isolated candidate API on `127.0.0.1:4010` used a private clone of publish state. Anonymous map returned 401, authenticated map returned 17 points / zero trips, and owner release reads retained the previous live release ID. The candidate could not rewrite live publish state during startup.
- Public post-cutover checks passed for `/`, `/blog`, `/photos`, `/lab`, `/lab/carriage`, `/plusplus7_admin_portal`; session returned 200 and anonymous owner-map returned 401. Authenticated HTTPS map returned exactly the reviewed seed data, and publish state reported the new active release. API responses retained `private, no-store`.
- `/data/carriage.json` matched reviewed configuration exactly: 17 raw points, 20 references, 11 distinct photos, six distinct articles, 14 overview groups. Both Yunnan photo references remain in a group at longitude 98–100, separate from Tibet. Main agent independently fetched and deep-compared the public map and confirmed this separation.
- All 36 public article payload HTML bodies matched the deployed candidate. Public photo metadata matched the candidate's 11 records. Public `index.e0393dfc.js` and room `913.868e9a71.js` matched deployed bytes; actual public Home references the new entry bundle.
- `verify-loading-host.mjs` passed 17 response checks with no errors: h2/Home 200, HTTP/1.1 compatibility, stable-data revalidation policy, immutable hashed assets, media access/cache, gzip/Vary, and owner API isolation.

No browser visual QA or new performance benchmark was run for this map-only release; public HTTP/content/bundle checks and the geographic regression tests define the verified boundary.

## Actual operation and final state

Executed through `ssh admin@plusplus7.com`:

1. Privately copied the active app into `/var/www/cirno11/staging/20261108-map-review-120951-dirty/app-candidate`, overlaid the four-file archive, and ran the checks above.
2. Ran `bash /var/www/cirno11/staging/20261108-map-review-120951-dirty/ops/activate-loading.sh`. The existing maintenance guard returned API 503, drained upstream sockets, STOPped verified old PID 21215, rejected pending publication, and captured rollback state before any activation mutation.
3. Verified candidate and rollback releases, created the new immutable release, retained only previous hashed `static/` files for old tabs, stopped the isolated candidate API, moved old app into a complete backup, switched app/current/publish ledger, and let systemd restart the API.
4. Verified the supervised service, authenticated owner reads and loopback binding before reopening public API ingress. Ran public content/map/hosting checks afterward.

Final state:

- Static: `/var/www/cirno11/current` → `/var/www/cirno11/releases/20261108-map-review-120951-dirty`.
- App: `/var/www/cirno11/app`.
- API: `cirno11-api.service` active, PID 23803, only `127.0.0.1:4000`.
- Publish ledger: succeeded, active release `20261108-map-review-120951-dirty`.
- Port 4010 and `/var/www/cirno11/.api-maintenance` absent.
- No nginx/DNS changes or nginx reload. Existing nginx SHA256 remains `4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299`.

Evidence is retained in the server stage and local ignored `output/deploy/20261108-map-review-120951-dirty/`: activation log, content comparison, source-overlay verification, candidate metadata, candidate API verification, public-map verification and hosting verification. No secrets are included in the public record.

## Rollback

- Previous static release: `/var/www/cirno11/releases/20261108-loading-recovery-002412-dirty`.
- Complete previous app: `/var/www/cirno11/app-before-20261108-map-review-120951-dirty`.
- Protected ledger/previous pointer backups: `/var/www/cirno11/backups/20261108-map-review-120951-dirty/`.

Run the retained guarded rollback transaction if required:

```sh
ssh admin@plusplus7.com 'bash /var/www/cirno11/staging/20261108-map-review-120951-dirty/ops/rollback-loading.sh'
```

It uses the same ingress/drain/STOP/no-pending exclusion, restores previous app/static/publish ledger and validates service health before reopening ingress. It does not alter nginx or persistent owner/media data. Before any later rollback, check whether a new owner map override has since been saved; do not discard it.

Activation script SHA256: `19bcbb8cd84d08004cf21fefa9b9e2fae4525fdbf3eb34667444d9af6d70cb6f`. Rollback script SHA256: `a36de03da626b74d253fac5869bfca74bbc67057188c1cb4e6caba7504d43f56`.
