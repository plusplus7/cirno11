# 2026-10-22 Mysterious Space HTTPS migration

- User explicitly approved deployment after reviewing the migration scope.
- Target: `https://plusplus7.com/lab/mysterious_space/`, SSH `admin@plusplus7.com`.
- Active release: `/var/www/cirno11/releases/20261022-mysterious-space-082146-dirty`.
- Previous and rollback release: `/var/www/cirno11/releases/20261022-081658-dirty` (captured from actual `current`, superseding the earlier deployment note).
- Staging: `/var/www/cirno11/staging/20261022-mysterious-space-082146`.
- Backups: `/var/www/cirno11/backups/20261022-mysterious-space-082146`.
- This release uses the existing production app as its baseline plus reviewed uncommitted game changes. Local repository HEAD was `f99dd1c03b4e58033a35717588f286220985bcb4`; this is explicitly a dirty deployment, not a build of that commit alone.

## Changes executed

1. SSH preflight: captured `current`, verified Node `22.12.0`, npm `10.9.0`, and active `cirno11-api.service`.
2. Copied the existing production app into isolated staging. Uploaded only `public/lab/mysterious_space/` and `scripts/migrate-mysterious-space.ts`; applied the small standalone-game navigation change to the production version of `src/client/publicRouting.ts`.
3. Used a staging-only generator transformation to migrate the single Lab entry in generated output before any persistent content change. The production generator was not replaced.
4. Verified candidate output, preserved all published posts (36), photos (11), unrelated Lab tools, friend links, About, and archives. Compared production source to the staging baseline before activation and checked that `current` had not changed.
5. Copied verified `dist` to the immutable release directory and ran `verifyRelease` again there.
6. Confirmed the active content store is GitHub. Executed `LAB_MIGRATION_BACKUP=<backup>/lab-before.json ./node_modules/.bin/tsx scripts/migrate-mysterious-space.ts --apply`. The backup was created with mode `0600`; only the game entry changed from the legacy HTTP URL to `kind: internal`, `route: /lab/mysterious_space/`.
7. Synchronized the game directory, navigation source, and migration tool into the persistent production app. Replaced source files using temporary-file renames. No local App, stylesheet, article-cover, route-document, content, or generated-manifest files were uploaded.
8. Activated via `ln -s <release> /var/www/cirno11/current.<task>` followed by `mv -Tf ... /var/www/cirno11/current`. No nginx configuration/reload or API restart was needed.

## Verification

- `npm run check`: passed in staging.
- Production app contains no tests. To run `npm test`, copied repository HEAD tests and this task's navigation regression test into staging only.
- Full staged suite: 79/84 passed. Five failures are existing differences between the repository tests and the deployed backend: Azure `prepareForSave`, expired-SAS readability, historical-release verification, missing publish-state reconstruction, and trusted reverse-proxy handling. Original production routing produced those same five failures plus the new standalone-game regression; the migration fixes the regression. No backend changes were included to resolve unrelated failures.
- `vitest run tests/publicRouting.test.ts`: 11/11 passed.
- `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static`: passed with normal TLS.
- `verifyRelease('./dist')` and `verifyRelease(<final release>)`: passed.
- All eight game files in the build matched the uploaded source bytes.
- Persistent production migration dry run reports `Game entry already migrated`; persistent game matches the active release. API service remained active.
- HTTPS `/`, `/blog`, `/photos`, `/lab`, and `/plusplus7_admin_portal`: 200 HTML.
- HTTPS game landing page, both puzzles, success page, Three.js, font JSON, crate texture, and heading image: 200 with expected MIME types. All eight response bodies matched the local reviewed files byte for byte. The no-slash URL redirects to the slash URL.
- Public manifest contains the internal game route and no obsolete `url` on that entry. `/api/session` returns expected unauthenticated Express JSON. A published media thumbnail returns 200 `image/webp` (55,986 bytes).
- Main agent's public browser acceptance passed: clicking the easy entry opens `game.html`; easy puzzle canvas, texture, and font load; holding W for 300ms moves z from 225 to 207 and releasing clears input state. The second puzzle loads its canvas, 50-row maze, texture, and font. Three.js, texture, and font requests all use HTTPS and return 200. Public manifest navigation points to the internal game route.
- Browser screenshot: [production game](../output/playwright/mysterious-space-production.png).

## Rollback

For recovery of this deployment, restore the previous static release atomically:

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-081658-dirty current.rollback-mysterious-space; mv -Tf current.rollback-mysterious-space current'
```

Restore `app/src/client/publicRouting.ts` from `<backup>/publicRouting.ts`. The `previously-absent` file identifies new app paths absent before migration; preserve a copy and remove only those migration paths if reverting persistent sources. Restore only the original game entry from `<backup>/lab-before.json` through `createContentStore(loadConfig())`, preserving other current Lab entries; do not overwrite the entire current metadata with an old array. Revalidate public routes, API, and media. Keep the failed release and backups for investigation.

The former port-8080 service was retained. The existing backend/test differences remain outside this migration's scope.
