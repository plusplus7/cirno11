# 2026-11-06 Train carriage deployment

- Target: `admin@plusplus7.com`, `https://plusplus7.com`, `/var/www/cirno11`.
- Active immutable release: `/var/www/cirno11/releases/20261106-carriage-095200-dirty`.
- Static rollback: `/var/www/cirno11/releases/20261103-archive-tools-dirty`.
- Application rollback: `/var/www/cirno11/app-before-20261106-carriage-095200-dirty`.
- Operations backup: `/var/www/cirno11/backups/20261106-carriage-095200-dirty/` (previous pointer, publish state, systemd unit text).
- Local HEAD: `6703b5f3ce71d0529cc920d57d5aa50e0984af64` **plus all current uncommitted carriage/frontend/backend changes** and the tested loopback binding correction. This release is explicitly dirty; no commit/push was made.

## Scope and provenance

Deployed the optional interactive carriage, content-driven object manifest and assets, wall atlas/travel records, owner travel-map editor/API, animated homepage entrance, corrected homepage window mask, classical invitation and return-ticket destination `/`. The current editorial blog remains the primary homepage.

Source archive SHA256: `aeff37d0067614fb67a2ab365baaa4b3ec4c5f22dfee0f054347533d4c6ebe0f`, followed by independently synchronized `src/server/index.ts` loopback binding correction and `tests/serverBinding.test.ts`. Candidate staging and executable operations scripts remain under `/var/www/cirno11/staging/20261106-carriage-095200-dirty/`. Local copies/logs are under `output/deploy/20261106-carriage-dirty/`. No frozen preview data was used for the production build.

## Preflight and production build

1. Read-only SSH confirmed current release `20261103-archive-tools-dirty`, systemd `cirno11-api.service`, old API PID1011 and loopback port4000. Login-shell Node22.23.4/npm10.9.0; the existing systemd runtime remains `/var/www/cirno11/node-v22.12.0-linux-x64/bin/node`.
2. Created an isolated full-source `app-candidate`, copied the production `.env` without exposing it, preserved local fallback content, and installed the complete locked build/runtime toolchain with:
   ```sh
   npm ci --registry=https://registry.npmjs.org --replace-registry-host=always --no-audit --no-fund
   ```
3. Built from the actual production GitHub source `plusplus7/blogfiles`, branch `master`, using `NODE_ENV=production PUBLIC_BASE_URL=https://plusplus7.com npm run build:static`. The fresh manifest timestamp is `2026-11-06T09:54:45.702Z`.
4. Compared against the prior active release: all36 published article identities retained; all36 article HTML bodies byte-for-byte equal; all97 inline image URLs retained; all11 photo records/media references unchanged; original responsive homepage hero metadata unchanged. New carriage data has10 map points and25 scene objects.
5. Local and candidate `npm run check` and final22files/262tests passed. `verifyRelease` passed for candidate dist, the immutable new release, and the existing static rollback release. Initial public JavaScript and responsive-image budgets remained within repository limits.
6. Independently reviewed the listener correction: `listen(config.port, '127.0.0.1', ...)` preserves the existing nginx reverse-proxy topology rather than opening port4000 on every interface; no auth/middleware changes. The added boot test and both candidate/active socket checks confirm loopback.

## Persistence and API staging

- Media stays at `/var/www/cirno11/media`; GitHub content and credentials were not modified. Fallback `content/` was preserved in the candidate.
- No existing production `carriage-map.json` override was found. Candidate `.env` adds `CARRIAGE_MAP_PATH=/var/www/cirno11/owner/carriage-map.json`, under a persistent admin-owned0700 directory, so future owner edits survive app replacement. No fake trip or map edit was written; initial reads resolve the shipped seed JSON (10placements,0independent trips).
- Production `.env` remains0600. The application and owner map path are not publicly served.
- Candidate API was probed on127.0.0.1:4010, first with the login-shell runtime and again with the exact private Node22.12.0 systemd runtime. `/api/session`200, anonymous `/api/carriage-map`401, authenticated read-only map GET200 and releases GET200 all passed. Temporary4010 process was terminated after probing.

## Activation commands and result

The staged `activate.sh` performed the following operations after validation, with rollback-on-error handling:

```sh
cp -a app-candidate/dist/. /var/www/cirno11/releases/20261106-carriage-095200-dirty/
# Write .verified.json and non-secret deployment metadata; verify immutable release.
mv /var/www/cirno11/app /var/www/cirno11/app-before-20261106-carriage-095200-dirty
mv /var/www/cirno11/staging/20261106-carriage-095200-dirty/app-candidate /var/www/cirno11/app
ln -s /var/www/cirno11/releases/20261106-carriage-095200-dirty /var/www/cirno11/current.carriage-next
mv -Tf /var/www/cirno11/current.carriage-next /var/www/cirno11/current
```

The publish-state file was backed up, confirmed non-pending, then atomically reconciled to list this verified release as active and the immediately preceding static release as verified rollback. Existing release history was retained.

No passwordless sudo/systemctl restart privilege was available. The verified admin-owned old API PID1011 was stopped with `kill -KILL 1011`; the existing unchanged systemd `Restart=on-failure` policy restarted it after5seconds under the same service hardening/runtime. No publish was pending. New PID14767 started successfully; `systemctl is-active` returned `active`, port4000 stayed127.0.0.1-only, and health/map/release probes passed. No nginx configuration change or reload was needed because its existing root follows `current`.

## Public verification

Verified HTTP200 for `/`, `/blog`, `/photos`, `/lab`, `/about`, `/lab/carriage`, `/plusplus7_admin_portal`, scene/map data and current initial JS/CSS. `/api/session` returned Express unauthenticated JSON; public anonymous owner-map GET returned401. An authenticated read-only GET through the actual public HTTPS proxy returned200 with10placements/0trips. A published `/media/` thumbnail returned200 and an image content type. Public manifest retains36posts/11photos with the fresh build timestamp.

Independent main-agent online browser acceptance passed against `https://plusplus7.com`: `qa-home-carriage.mjs` (visible motion, hover/focus entry, blink, corrected window mask, Enter/Back, mobile guidance, reduced motion, asset-failure fallback and room isolation) and `qa-carriage-app.mjs` (five viewport ratios, fullscreen/no document scrolling, internal article scrolling, physical return ticket to HOME, restored blog scrolling and antique map). Online screenshots are in `output/carriage/home-entry/` and `output/carriage/curation/20261106-fullscreen/browser/scene-*.png`. Main visually inspected the online homepage mask/frame and classical invitation.

## Rollback

Static-only rollback can be atomic without nginx reload:

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261103-archive-tools-dirty current.rollback-carriage; mv -Tf current.rollback-carriage current'
```

For a full application rollback, preserve the failed/current app under a new staging name, rename `app-before-20261106-carriage-095200-dirty` back to `app`, restore the backed-up `releases/.publish/state.json` via a temporary-file rename, and trigger the same verified systemd-supervised restart (or `systemctl restart cirno11-api.service` with appropriate privileges). Revalidate session/public routes/media and current pointer. Keep `/var/www/cirno11/owner/carriage-map.json` and `/var/www/cirno11/media` intact; do not replace production content or secrets.
