# 2026-10-22 Header avatar deployment

- User selected their supplied icon for the small avatar left of `plusplus7`, preserving header size. Deployment continues the authorized production refinements.
- Target: `https://plusplus7.com`, SSH `admin@plusplus7.com`.
- Active release: `/var/www/cirno11/releases/20261022-header-avatar-115120-dirty`.
- Previous / rollback: `/var/www/cirno11/releases/20261022-home-fox-final-104600-dirty`.
- Staging and backups use the matching task directory under `/var/www/cirno11/staging/` and `/var/www/cirno11/backups/`.
- Local HEAD remains `f99dd1c03b4e58033a35717588f286220985bcb4` plus reviewed uncommitted changes; this is a dirty deployment.

## Scope and execution

- Only `src/client/App.tsx`, `src/client/styles/app.css`, and new `src/client/assets/fox-header-avatar.webp` were synchronized after comparing production/local source. The original Downloads JPEG was not uploaded; the deployed asset is a roughly 3 KB, 96px optimized WebP.
- The avatar displays at 28px inside the brand link with empty decorative alt text. The brand uses inline flex and the narrowest viewport receives compact spacing. Local 320px/390px/1440px verification confirmed the baseline header height remains 61px with no horizontal overflow.
- Main agent's local type check, 87 tests, static build, release verification, and diff check passed.
- Copied production app into isolated staging, excluded dependencies/dist/Git, linked production dependencies, and uploaded only the three reviewed files. Production environment/content remained on-server.
- Staging `npm run check`, `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static` with normal TLS, and `verifyRelease('./dist')` passed. Complete manifest comparison after removing only `generatedAt` was identical, including the final approved fox hero.
- Copied dist into an immutable release and repeated `verifyRelease` there. Backed up/rechecked the prior source files and pointer. Synchronized app source/asset through temporary-file renames, then atomically switched `current` using `ln -s` / `mv -Tf`.
- API stayed active; no restart, nginx reload/configuration change, or production data mutation.

## Public acceptance

- Home, Blog, Photos, Lab, About, admin entry, Mysterious Space, and API session returned 200 with expected MIME types/session JSON.
- JS `index.aa840fbb.js` and CSS `index.36b9ca86.css` returned 200. The avatar's bundled base64 bytes exactly match the optimized WebP source.
- Final hero hash `e48d6a3dc7` remains intact; its JPEG and a published WebP media thumbnail both returned 200.
- Main-agent public browser acceptance: at widths 1440, 390, and 320px, header height remains 61px, avatar width is 28px, and document overflow is absent. Avatar decoding succeeded. A cache-busting homepage query was used to refresh the initially cached HTML and confirm the new bundle. Screenshots: `output/playwright/production-header-avatar-{1440,390,320}.png`.

## Rollback

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-home-fox-final-104600-dirty current.rollback-header-avatar; mv -Tf current.rollback-header-avatar current'
```

For persistent-source rollback, restore `src/client/App.tsx` and `src/client/styles/app.css` from `/var/www/cirno11/backups/20261022-header-avatar-115120-dirty/` using temporary-file renames. `new-files.txt` records the added optimized avatar, which may remain unused. Preserve production content/secrets and revalidate routes, API, and media.
