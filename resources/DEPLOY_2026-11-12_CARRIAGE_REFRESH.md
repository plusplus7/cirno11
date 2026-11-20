# 2026-11-12 carriage refresh deployment

Status: deployed and verified. The owner explicitly requested deployment after local acceptance. Active release is `/var/www/cirno11/releases/20261112-carriage-refresh-dirty`, activated at `2026-11-12T03:52:03.685Z` (`11:52:03 +08:00`). Previous active release was `/var/www/cirno11/releases/20261112-030628`, a later owner publish after the client refactor deployment.

## Scope and source

- Target: `admin@plusplus7.com`, deployment root `/var/www/cirno11`. Existing root SSH key access performed the guarded activation; no machine permissions, secrets, nginx settings or dependency installations changed.
- Repository HEAD: `c91b03669ad5de7a8d6a9cc91712aab2a2b88d46`, with accepted uncommitted carriage changes. The release is explicitly marked `dirty`; it is not a clean commit deployment.
- Production was copied to isolated staging at `/var/www/cirno11/staging/20261112-carriage-refresh-dirty/app-candidate`. Only `config/carriage-scene.json`, `config/carriage-curation.json`, `config/carriage-inventory.json` and the two new curated photographs (`1794325964341-3b42672d-af0`, `1794326066250-a4be427d-380`) were overlaid. No local runtime/refactor source files replaced production files.
- The overlay archive SHA256 is `57243584e78fb334beeafdd26e036814beb37debaea73c1ed0838a69f2889070`. Candidate source comparison found only those five intentional differences plus the generated `src/client/generated/site-data.json` from the build. The generated source was not copied over the live app's original generated source.
- Before staging, production public manifest SHA256 was `33db1081a43f6aef3dddc5f6857d940425e299c6e5e582142de6674d32a7c8e9`, exactly the accepted 36-article / 12-photo snapshot. After building, every article payload and all manifest semantics matched the active production release; only `generatedAt` changed. Home metadata, photography, Lab tools, links, about content and archives were preserved.
- Effective map reading used `CarriageMapStore.read()`. The configured override `/var/www/cirno11/owner/carriage-map.json` does not yet exist, so the current production placements/trips seeds apply. Revision is `d031bf45f59ca1adc797477bfb76a126f15a2a97b1f7272f39e0b989bc4b030d`, with 17 placements and no independent trips. Both seed bytes and override absence were preserved. No coordinates or travel records changed.

## Preflight, build and activation

The existing local acceptance remains in [the refresh implementation evidence](../openspec/changes/archive/2026-11-19-refresh-carriage-20261112/implementation-evidence.md): typecheck, 54 test files / 462 tests, complete browser checks and a five-sample controlled absolute-budget run passed. On production, API and guestbook were active before deployment, Node was 22.23.4, available memory was about456MiB and free disk about1.5GiB.

Actual production command sequence:

1. Read current release, API unit, publish ledger, effective map and source fingerprints through SSH; copy the exact live app into isolated staging.
2. Upload the scoped archive with `scp`, verify its SHA256 and extract only the five listed paths into the candidate.
3. Run `NODE_OPTIONS=--max-old-space-size=384 npm run build:static` in the candidate. It exited0. Run `verifyRelease()` for both candidate `dist` and the copied immutable release; both passed.
4. Confirm all36 article payloads, all12 photography rows, other manifest fields and public map JSON retain production content. The new public scene SHA256 is `b8f84d1222fd5d3a2659492d7b88f84d201a0e96480696f9e3f5a818ca5c0a6b`, exactly the accepted local frozen public scene. The release contains25 objects and only11 referenced generated photography copies.
5. Execute `python3 /var/lib/cirno11-deploy/20261112-carriage-refresh-dirty/transaction.py activate`. Script SHA256: `03d1f0df805af3edcf396e14105102835c0ae07af66d5d6faf799f4e370d53ec`. It checked all534 original source/content/config file fingerprints, current pointer, ledger hash and map state before stopping the API, then checked again at the stopped boundary. It backed up the prior three configs, missing/new asset states, app dist, unit snapshot and publish ledger; atomically installed the five files, synchronized app dist, switched `current`, updated the publish ledger and restarted the API. Loopback API health passed and the script exited0. Guestbook was not stopped. Nginx reload was unnecessary.

Post-activation source verification confirmed the only changed existing app files are the three carriage configs; the two photographic assets are new. Environment, source content, effective map, runtime code and dependencies remain unchanged. The publish ledger reports `activeReleaseId=20261112-carriage-refresh-dirty`, job `succeeded`; no second live publish was triggered for testing.

## Public verification

- HTTP200 for `/`, `/blog`, `/photos`, `/lab`, `/lab/carriage`, `/plusplus7_admin_portal`, manifest, scene and map JSON. `/api/session` returns unauthenticated Express JSON. A real published photographic thumbnail returns200 and42394 bytes.
- Fresh unauthenticated GET `/api/releases`, GET `/api/publish` and POST `/api/publish` each return401. Ledger hash remains unchanged after these rejected requests.
- Main-agent independent public Chromium verification completed at `2026-11-12T03:52:41.333Z`: full initial readiness is true, the public scene exactly matches the accepted scene, all25 objects are present, all11 real displayed photos decode individually, all17 raw map point IDs match the successful public JSON response, tabletop photography is《库克山 日照金山》, and there are no page errors.
- API and guestbook services remain active. The active static pointer and public scene hash match this release. Browser evidence and redacted HTTP/auth/content/source reports are retained at `output/deploy/20261112-carriage-refresh-dirty/`; the production build log is copied there as well.

The earlier client-refactor relative timing gate failures remain recorded in [that deployment record](DEPLOY_2026-11-12_REFACTOR.md). This scope did not change runtime code or establish that those relative regressions were fixed. The current carriage's local absolute budgets passed; there is no new five-sample public production performance claim.

## Guarded rollback

Root-private backups and pre/post fingerprints are at `/var/lib/cirno11-deploy/20261112-carriage-refresh-dirty/`. Previous release `/var/www/cirno11/releases/20261112-030628` is retained. No release cleanup occurred.

```sh
python3 /var/lib/cirno11-deploy/20261112-carriage-refresh-dirty/transaction.py rollback
```

Run as root. It refuses rollback if a newer current pointer/publish ledger, any app content/config/source, or effective map state has changed. It checks again after stopping the API, restores the previous five-file state, app dist, static pointer and ledger, restarts the API and waits for health. Script syntax was validated locally and on the server; rollback was prepared but not executed because deployment verification passed. It deliberately refuses to overwrite later owner edits or publications.
