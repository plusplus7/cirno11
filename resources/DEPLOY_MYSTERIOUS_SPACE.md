# Mysterious Space migration — deployment preparation

Prepared 2026-10-22. Subsequently authorized and deployed; actual execution is recorded in [the deployment record](DEPLOY_2026-10-22_MYSTERIOUS_SPACE.md).

## Reviewed change

- Vendor the existing static WebGL game into `public/lab/mysterious_space/`, including the landing page, both puzzles, JavaScript, and images.
- Serve it at `https://plusplus7.com/lab/mysterious_space/`. The slash matters for relative game resources; verify the no-slash URL redirects to the slash URL.
- Change only the existing Lab entry `tool-1783491566981` (`神秘空间小游戏`) from the HTTP external URL to `kind: internal`, `route: /lab/mysterious_space/`, removing its obsolete `url` field. Retain its name, description, image, enabled state, and all other entries.
- Rsbuild copies `public/` into `dist/`. Existing nginx static `try_files` and `index index.html` should serve the directory directly. This is expected to need no nginx change, reload, or API restart.

## Approval boundary

`SRE_AGENT.md` requires explicit confirmation before SSH or production changes. After the local implementation and verification are complete, obtain confirmation for SSH, staged upload/build, the single production Lab metadata edit, app source synchronization, and release activation. Do not remove the old port-8080 service as part of this migration.

## Steps after confirmation

1. Recheck `readlink /var/www/cirno11/current`, `cirno11-api.service`, Node/npm versions, and current app files. Latest recorded active release is `/var/www/cirno11/releases/20261022-080658-dirty`; use the actual current target as rollback input.
2. Create a timestamped staging directory and backup directory. Back up the affected app files and the original Lab entry without printing production environment variables or content credentials.
3. Stage from the current production app and content, retaining its dependencies, environment, and media configuration. Apply only the reviewed migration files; do not upload the local `content/` tree or generated local manifests.
4. Determine the production content store from configuration without printing secrets. `createContentStore` selects GitHub when the three GitHub settings are configured; otherwise it uses `CONTENT_ROOT`. Prepare the Lab metadata edit through the active store, with an exact ID/old-URL guard and a backup. Do not assume editing `app/content/data/lab.json` changes the active store.
5. In staging run `npm run check`, `npm test`, `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static`, and `verifyRelease` against the resulting output. Verify the built Lab manifest points to the new route and every game resource exists. Preserve production content counts and unrelated fields.
6. Copy verified output to a new immutable release and run `verifyRelease` against that directory. Synchronize reviewed app source and `app/public/lab/mysterious_space/` so future admin publishing retains the game. Commit the single production Lab metadata edit through the active content store. If the store cannot isolate staged metadata, keep the live edit until after candidate verification and immediately before activation.
7. Activate with a temporary symlink followed by `mv -Tf` onto `/var/www/cirno11/current`. A symlink-only change should require neither nginx reload nor API restart.
8. Verify HTTPS landing page, both puzzle pages, representative JavaScript/image files, no-slash redirect, browser WebGL startup and keyboard controls, and Lab card navigation. Check `/`, `/blog`, `/photos`, `/lab`, `/api/session`, and a current media file. Report exact commands, active release, and rollback target.

## Rollback

Restore the captured previous `current` symlink atomically. Restore the backed-up Lab entry through the same active content store and restore changed app source/static files so later admin publication does not silently reintroduce the migration. Revalidate main routes and API. Keep the failed release and backups for investigation.
