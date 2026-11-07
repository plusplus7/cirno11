# Deploy Notes

Latest production deployment: [2026-11-08 Loading recovery correction](DEPLOY_2026-11-08_LOADING_RECOVERY.md). Previous: [2026-11-07 Loading optimization](DEPLOY_2026-11-07_LOADING.md). Earlier: [2026-11-06 Train carriage](DEPLOY_2026-11-06_CARRIAGE.md). Earlier: [2026-11-03 Archive tools](DEPLOY_2026-11-03_ARCHIVE_TOOLS.md). Earlier:  [2026-10-22 Header avatar](DEPLOY_2026-10-22_HEADER_AVATAR.md). Earlier deployments: [Final approved Home fox illustration](DEPLOY_2026-10-22_HOME_JOURNEY.md), [Home, About, sidebar, and cover refinements](DEPLOY_2026-10-22_UI_REFINEMENTS.md), [Mysterious Space migration](DEPLOY_2026-10-22_MYSTERIOUS_SPACE.md), [2026-10-22 UI deployment](DEPLOY_2026-10-22.md).

1. Configure environment variables from `.env.example`.
2. Run `npm run build:static` to generate public frontend assets.
3. Start the Express admin API with `npm start`.
4. Point nginx at the active `current` release directory and proxy `/api/` to Express.
5. Use `docs/nginx.conf.example` as the nginx baseline.

Set `PUBLIC_BASE_URL` to the externally visible origin for the environment before building; it is used in canonical URLs, sitemap and Atom output. Preview builds must use the preview origin, never the production origin.

Public releases are written under `releases/<timestamp>` and activated by switching the `current` symlink after verification.
Publish state is stored under `releases/.publish/state.json`. Back up or preserve this file with the release directories. `RELEASE_RETENTION` controls verified release retention and defaults to 5; `PUBLISH_LOG_MAX_BYTES` defaults to 65536.

Production startup rejects default/weak `ADMIN_PASSWORD` and `SESSION_SECRET` values. Use at least 12 password characters and a random session secret of at least 32 characters. `SESSION_TTL_HOURS` defaults to 8.

Photo uploads use multipart requests and Express accepts files up to 100MB on `/api/photos/upload`. Set nginx `client_max_body_size 100m;` in the HTTPS server block or proxied `/api/` location, then run `nginx -t && nginx -s reload` with sudo-capable access. Without this, nginx can return `413 Request Entity Too Large` before Express receives the upload.

Azure-backed photos require outbound HTTPS access from both the admin API and the static-build process to standard `*.blob.core.windows.net` hosts. Keep normal certificate verification enabled; do not run the service or build with `NODE_TLS_REJECT_UNAUTHORIZED=0`. No SSH proxy tunnel or anonymous thumbnail-generation endpoint is required.

`LOCAL_MEDIA_ROOT/photos/thumbnails` must remain writable and persistent across releases. Only the generated 800px WebP is stored locally for Azure-backed photos, but preserve or back up this directory to avoid unnecessary re-downloads. Publish can self-heal a missing WebP from a still-valid SAS; an expired, invalid, or unreachable original fails the candidate build while leaving the active release unchanged.
