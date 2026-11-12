# Engineering Notes

- Handwritten client and JS/TS QA code uses the pinned Prettier configuration: `npm run format` / `npm run format:check`. Generated site data, content, public assets, vendor/ops sources and historical evidence are excluded; formatting changes stay separate from behavior/path migrations. Formatting the source never replaces type, behavioral or build/performance verification.
- Client refactor acceptance and current implementation evidence: [OpenSpec design](../openspec/changes/refactor-client-module-boundaries/design.md), [evidence](../openspec/changes/refactor-client-module-boundaries/implementation-evidence.md). Public modules must not import the application entry or owner workspace; dependencies flow from entry to feature to shared presentation/contracts.

- Frontend: Rsbuild, React, TypeScript.
- Backend: Express, TypeScript, owner-only admin API.
- Public listing data is generated at build time into the versioned `src/client/generated/site-data.json`; full articles are emitted as `/data/posts/<slug>.json` and search is emitted separately as `/data/search-index.json`.
- Article payloads include deterministic H2-H4 outline IDs, reading statistics, and public context links. The manifest contains summaries and a deterministic `home` model but no article bodies.
- `scripts/generate-route-documents.ts` creates crawlable route HTML with sanitized published article bodies, `404.html`, sitemap, robots policy, and Atom output after Rsbuild completes. Static bodies use `data-prerendered-article` and remain visible until the client payload is ready.
- `src/client/admin/AdminApp.tsx` is dynamically imported only for `/plusplus7_admin_portal`; release verification rejects owner workspace strings in initial public JavaScript.
- The public-data generator uses the existing `sharp` pipeline to emit versioned AVIF/WebP home-image widths and an optimized JPEG fallback under `/generated/images/`.
- GitHub is the intended content source when `GITHUB_OWNER`, `GITHUB_REPO`, and `GITHUB_TOKEN` are configured.
- Local file content under `content/` is used as a development fallback.
- Photography media is stored through `MediaStorage`. Local uploads retain an original and an 800px WebP; Azure-backed photos retain only the deterministic WebP and publish the submitted SAS URL as their original reference.
- Azure photo references accept only HTTPS blob-scoped SAS URLs on standard `*.blob.core.windows.net` hosts with `sr=b`, exactly `sp=r`, `spr=https`, a signature, and a future expiry. Account/container scope, extra permissions, fragments, credentials, redirects, and incompatible IP restrictions are rejected; errors and logs use a redacted blob identity.
- Azure downloads use normal TLS verification, reject redirects, time out across the full response stream, enforce a streamed 100MB cap, require an image response, and pass through Sharp's input/pixel limits before an atomic thumbnail replacement.
- Admin save prepares Azure thumbnails through an authenticated CSRF-protected owner operation. Rotating only the SAS query preserves the photo ID and reuses an existing thumbnail; changing the blob path or finding the WebP missing regenerates it.
- Public-data generation checks published Azure thumbnails with bounded concurrency and self-heals missing files from the original. Public clients never call a write endpoint when an image fails.
- Shared runtime content validation is applied to local/GitHub reads and writes. Existing historical slugs remain supported, while new identities must be path-safe and dates saved by admin use `YYYY-MM-DD`.
- Publish state is atomically persisted under `<releases>/.publish/`; immutable verified releases are retained and can be atomically reactivated.
- Release verification checks article-body/heading markers, generated responsive-image references, an initial JavaScript budget of 270 kB raw, and a smallest modern home-image candidate budget of 80 kB.
- Owner mutations require an authenticated expiring session, a matching origin when present, and the CSRF token returned by session/login APIs.

- Mysterious Space is a standalone static game under `public/lab/mysterious_space/`, copied into every release. Its links bypass SPA navigation; keep its vendored runtime, font, and images together. Production content migration and rollback: [game deployment](DEPLOY_MYSTERIOUS_SPACE.md).

- The owner API binds only to `127.0.0.1`; nginx is the public ingress. Keep loopback binding during source/API deployments. `tests/serverBinding.test.ts` boots the real entrypoint and checks the listener plus session endpoint.

- Article `cover` is the unchanged source reference; optional public `coverImage` contains generated presentation metadata. Home/archive/header and prerendered article HTML use only this metadata, with matching AVIF/WebP source sets and a JPEG fallback. Missing/failed optional presentation is omitted; clients never fall back to the original.
- `scripts/lib/coverImages.ts` is shared by production and lossless-preview builds. It emits content-addressed 480/960/1440px candidates where source dimensions permit, bounded to 120,000 bytes at <=960px and 250,000 bytes above. It preserves article HTML/inline media. `/generated/covers/` is rebuilt from current public references; private `.cache/article-covers/` retains reusable bytes and derivatives and must never be served or committed.
- Cover downloads accept HTTPS public destinations only, pin vetted DNS into each TLS connection, validate every redirect (maximum three), and enforce a 30s whole-download deadline, 40MiB streamed input cap and 100MP decode cap. Local sources must resolve beneath the configured media root, including symlinks. Azure SAS validation is reused for query-independent cache reuse; rotating a valid query for the same blob reuses private bytes. Legacy/anonymous Azure covers use the generic safe HTTPS download boundary without imposing or changing the owner photography SAS contract. Other remote sources, and unchanged Azure URLs, are fetched on subsequent builds so changed bytes receive new hashes. A transient network refresh failure may reuse checksum-verified private bytes with a redacted warning; unsafe destinations and HTTP rejection never use this fallback. Cover failures warn with a fully redacted optional-cover diagnostic; required photography retains its existing failure behavior.

- Guestbook is a separate loopback process with private SQLite outside static/releases; no owner credentials or content-write access. Owner-only management uses a session/CSRF-protected fixed private proxy. Runtime/API/security rules: [GUESTBOOK.md](GUESTBOOK.md).

## Client module boundaries

`App.tsx` owns route orchestration. `public/siteData.ts`, `navigation.tsx`, `documentMetadata.ts` and `layout/PublicShell.tsx` support independent modules in `public/pages/`; pages never import App. Experiment and owner implementations remain dynamic imports. `guestbook/GuestbookEntry.tsx` owns the shared lazy guestbook entry.

`admin/AdminApp.tsx` owns session, draft identity/body, saved draft, library visibility and publish feedback. Feature panels live in `admin/posts`, `photos`, `lab`, and `friends`. The map remains mounted with hidden visibility across tabs. The shared Markdown preview hook retains debounce, stale-response protection and each caller's inactive behavior; Lab kind changes invalidate inactive preview state.

`styles/app.css` imports tokens, base, public, article and shared guestbook rules in cascade order. Owner-only rules load from `styles/admin.css` with the owner chunk, including `guestbook/guestbook-admin.css` imported before the original owner rules; loading/error shell rules stay in base. Unused legacy carriage selectors were removed after source-reference and computed-style checks. `rsbuild.config.ts` shares only the emitted duplicate Azure validator dependency between async consumers; it remains outside the initial public closure.
- PublishService snapshots and serializes atomic state-file writes within its owner-process instance; concurrent build log callbacks must not race on state.json.next. A caller receives its own persistence error and later queued writes may recover. This preserves the existing single-owner-process deployment model and does not provide multi-process publication coordination.
