# Engineering Notes

- Frontend: Rsbuild, React, TypeScript.
- Backend: Express, TypeScript, owner-only admin API.
- Public listing data is generated at build time into the versioned `src/client/generated/site-data.json`; full articles are emitted as `/data/posts/<slug>.json` and search is emitted separately as `/data/search-index.json`.
- Article payloads include deterministic H2-H4 outline IDs, reading statistics, and public context links. The manifest contains summaries and a deterministic `home` model but no article bodies.
- `scripts/generate-route-documents.ts` creates crawlable route HTML with sanitized published article bodies, `404.html`, sitemap, robots policy, and Atom output after Rsbuild completes. Static bodies use `data-prerendered-article` and remain visible until the client payload is ready.
- `src/client/AdminApp.tsx` is dynamically imported only for `/plusplus7_admin_portal`; release verification rejects owner workspace strings in initial public JavaScript.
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
