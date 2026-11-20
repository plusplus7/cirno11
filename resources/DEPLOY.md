# Deploy Notes

Current nginx route behavior and rollback: [2026-11-20 whole-site HTTP 404](DEPLOY_2026-11-20_WHOLE_SITE_404.md).

Current production release: [2026-11-20 frontend refactor follow-up](DEPLOY_2026-11-20_REFACTOR_FOLLOWUP.md). Previous: [2026-11-20 owner publishing and retention verification](DEPLOY_2026-11-20_OWNER_PUBLISH.md), [2026-11-20 article image focus and article 404](DEPLOY_2026-11-20_READING_FOCUS.md), [2026-11-19 catalog write guards](DEPLOY_2026-11-19_CATALOG_WRITE_GUARDS.md), [2026-11-19 article and Lab regression fixes](DEPLOY_2026-11-19_ARTICLE_LAB_FIXES.md).

Operator-run repair and subsequent owner publish verified: [2026-11-18 publish retention repair](PUBLISH_REPAIR_2026-11-18.md).

Read-only incident diagnosis: [2026-11-18 owner publish cleanup permission failure](PUBLISH_DIAGNOSIS_2026-11-18.md).

Latest production deployment: [2026-11-19 unified Lab catalog](DEPLOY_2026-11-19_LAB_CATALOG.md). Previous: [2026-11-19 Caeloris management and track updates](DEPLOY_2026-11-19_CAELORIS.md). Previous: [2026-11-18 Caeloris](DEPLOY_2026-11-18_CAELORIS.md). Previous: [2026-11-18 Archive journal homepage](DEPLOY_2026-11-18_ARCHIVE_JOURNAL.md). Previous: [2026-11-18 Web security](DEPLOY_2026-11-18_WEB_SECURITY.md). Previous: [2026-11-17 Server-persisted photo EXIF](DEPLOY_2026-11-17_PHOTO_EXIF_CACHE.md). Previous: [2026-11-17 Photo modal EXIF](DEPLOY_2026-11-17_PHOTO_EXIF.md). Previous: [2026-11-16 RSS and homepage experiment icons](DEPLOY_2026-11-16_RSS_HOME_ICONS.md). Previous: [2026-11-13 New Zealand carriage map correction](DEPLOY_2026-11-13_NEW_ZEALAND_MAP.md). Previous: [2026-11-12 Carriage refresh](DEPLOY_2026-11-12_CARRIAGE_REFRESH.md). Previous: [2026-11-12 Client refactor](DEPLOY_2026-11-12_REFACTOR.md). Previous: [2026-11-10 Unified guestbook and article outline](DEPLOY_2026-11-10_GUESTBOOK.md). Previous: [2026-11-08 Private traffic diagnostics API and admin UI](DEPLOY_2026-11-08_TRAFFIC_API.md). Previous: [2026-11-08 Map registration and geographic labels](DEPLOY_2026-11-08_MAP_LABELS.md), [2026-11-08 Owner-confirmed travel map](DEPLOY_2026-11-08_MAP_REVIEW.md), [2026-11-08 Loading recovery correction](DEPLOY_2026-11-08_LOADING_RECOVERY.md). Earlier: [2026-11-07 Loading optimization](DEPLOY_2026-11-07_LOADING.md), [2026-11-06 Train carriage](DEPLOY_2026-11-06_CARRIAGE.md), [2026-11-03 Archive tools](DEPLOY_2026-11-03_ARCHIVE_TOOLS.md). Earlier:  [2026-10-22 Header avatar](DEPLOY_2026-10-22_HEADER_AVATAR.md). Earlier deployments: [Final approved Home fox illustration](DEPLOY_2026-10-22_HOME_JOURNEY.md), [Home, About, sidebar, and cover refinements](DEPLOY_2026-10-22_UI_REFINEMENTS.md), [Mysterious Space migration](DEPLOY_2026-10-22_MYSTERIOUS_SPACE.md), [2026-10-22 UI deployment](DEPLOY_2026-10-22.md).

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

地理访问诊断的应用候选必须基于实际生产源码精确叠加，保留内容、地图、配置与私有环境；root 生成器/离线库更新独立交付。详见 [TRAFFIC_GEO_ROOT_OPERATOR.md](TRAFFIC_GEO_ROOT_OPERATOR.md)，实际 release/备份/验证记录在 OpenSpec `add-traffic-geolocation` 的实施证据中。完成新 unit 受限试跑及站主三类页面确认前不得恢复 hourly；旧 e112 的哈希/plan/state 不重写、不复用。

2026-11-09地理诊断已完成真实hourly验收；当前应用release `20261109-traffic-geo-api-041444`。应用依赖仍通过固定symlink指向 `/var/www/cirno11/app-before-20261109-traffic-geo-api-041444/node_modules` 的原物理依赖，清理前必须先显式迁移/验证，不能把该备份当作闲置目录删除。应用回滚入口为 `/var/www/cirno11/staging/20261109-traffic-geo-api-041444/rollback-app.sh`，会拒绝内容/config/env/runtime漂移；root数据/生成器回滚与应用事务独立，详见地理root资源。保留所有日志、采集marker和成功快照，不自动清理其他release或数据版本。
