# 2026-10-22 Home journey illustration deployment

- User requested a redesigned Home opening illustration; deployment continues the authorized production refinements.
- Target: `https://plusplus7.com`, SSH `admin@plusplus7.com`.
- Active release: `/var/www/cirno11/releases/20261022-home-journey-085230-dirty`.
- Previous / rollback: `/var/www/cirno11/releases/20261022-sidebar-spacing-084800-dirty`.
- Staging and backups: the matching task directory under `/var/www/cirno11/staging/` and `/var/www/cirno11/backups/`.
- Local HEAD remains `f99dd1c03b4e58033a35717588f286220985bcb4` plus reviewed uncommitted changes. This is a dirty deployment.

## Scope and execution

Replaced the Home illustration with a single train-window mountain/lake scene. The full composition displays without height clipping on desktop and mobile.

1. SSH preflight confirmed the expected previous pointer and active API. Compared production sources with the local files.
2. Copied the production app into isolated staging, excluding dependencies, dist, and Git; linked the production dependencies. Uploaded only `src/client/assets/home-window-journey.jpg` and `src/client/styles/app.css`.
3. Patched the production-baseline `scripts/generate-public-data.ts` by replacing only `home-entry-scenes.jpg` with `home-window-journey.jpg`. The original four-panel asset remains intact. No full local generator replacement, content, environment, or backend changes were uploaded.
4. Main agent's local check, 87 tests, static build, release verification, and desktop/mobile preview passed. Staging `npm run check`, `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static` with normal TLS, and `verifyRelease('./dist')` passed.
5. Compared the complete manifest after removing only `generatedAt` and `home.heroImage`: identical. New hero dimensions are 1672×941. All posts, photos, About, article-cover order, sidebar spacing, and Mysterious Space content remain intact.
6. Copied dist to a new immutable release and repeated `verifyRelease` there. Rechecked the previous pointer and backed-up production source files before activation.
7. Synchronized only the new JPEG, patched generator, and stylesheet using temporary-file renames; atomically activated via `ln -s <release> current.<task>` followed by `mv -Tf current.<task> current`. API remained active; no restart or nginx reload/configuration change.

## Acceptance

- HTTPS Home, Blog, Photos, Lab, About, admin entry, and Mysterious Space returned 200 HTML. `/api/session` returned the expected 200 unauthenticated JSON.
- Public JS `index.13b297f5.js` and CSS `index.c121267b.css` returned 200 with correct MIME types.
- Public hero asset hash `1540b6be33` matches the new source. JPEG fallback and all six AVIF/WebP responsive sizes returned 200 with image MIME types. A published WebP media thumbnail also returned 200.
- Main agent checked the live page at 390px and 1440px: the new illustration loaded and decoded, with the complete composition visible and no cropping. Screenshots: [mobile](../output/playwright/production-journey-hero-mobile.png), [desktop](../output/playwright/production-journey-hero-desktop.png).
- No production admin write/publish mutation was performed. No rollback was needed.

## Rollback

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-sidebar-spacing-084800-dirty current.rollback-home-journey; mv -Tf current.rollback-home-journey current'
```

For persistent-source rollback, restore `src/client/styles/app.css` and `scripts/generate-public-data.ts` from `/var/www/cirno11/backups/20261022-home-journey-085230-dirty/` using temporary-file renames. `new-files.txt` records the added JPEG; it can remain unused, preserving the generated artifact. Preserve production content and secrets; revalidate public routes, API, and media.

## Followup: User's fox character in the train scene

- Active release: `/var/www/cirno11/releases/20261022-home-fox-090730-dirty`.
- Previous / rollback: `/var/www/cirno11/releases/20261022-home-journey-085230-dirty`.
- Staging and backups: matching task directory under `/var/www/cirno11/staging/` and `/var/www/cirno11/backups/`.
- Added only `src/client/assets/home-window-fox.jpg` and patched the production-baseline generator's single image filename from `home-window-journey.jpg` to `home-window-fox.jpg`. Existing illustration files remain intact. CSS was unchanged. The user's Downloads reference image was not uploaded.
- Local check, all 87 tests, build, `verifyRelease`, and diff checks passed; desktop/mobile local previews showed the full character and composition. Production baseline staging check, normal-TLS production-content build, and `verifyRelease` against staging and immutable release passed.
- Compared the entire manifest after removing only `generatedAt` and `home.heroImage`: identical. The new hero remains 1672×941. Backed up the previous generator/pointer, checked they were unchanged, and synchronized the new generated JPEG plus the single-line generator change using temporary-file renames. Activated with guarded atomic `ln -s` / `mv -Tf`. API remained active, with no restart or nginx reload.
- Public Home, Blog, Photos, Lab, About, admin entry, Mysterious Space, and API session all returned 200 with expected types/session JSON. New JS `index.ef467fc8.js` and unchanged CSS `index.c121267b.css` returned 200. Hero hash `d0f450960b` matches the generated JPEG; the fallback and all six AVIF/WebP variants returned 200, as did a production media thumbnail.
- Public browser acceptance at 390px and 1440px confirmed successful image decode, the complete character, and a natural gaze out the train window. Screenshots: [mobile](../output/playwright/production-fox-hero-mobile.png), [desktop](../output/playwright/production-fox-hero-desktop.png). No rollback was needed.

Fox-image static rollback:

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-home-journey-085230-dirty current.rollback-home-fox; mv -Tf current.rollback-home-fox current'
```

Restore `scripts/generate-public-data.ts` from `/var/www/cirno11/backups/20261022-home-fox-090730-dirty/` for persistent-source rollback. The unused generated JPEG may remain preserved; the prior journey image is intact. Keep production content and secrets unchanged.

## Followup: Relaxed right hand

- Active release: `/var/www/cirno11/releases/20261022-home-fox-relaxed-091650-dirty`.
- Immediate previous / rollback: `/var/www/cirno11/releases/20261022-home-fox-090730-dirty`.
- Staging and backups use the matching task directory under `/var/www/cirno11/staging/` and `/var/www/cirno11/backups/`.
- Added only `src/client/assets/home-window-fox-relaxed.jpg`. Patched the production-baseline generator's single source filename from `home-window-fox.jpg` to `home-window-fox-relaxed.jpg`. The corrected right hand rests on the table, retaining the character expression and scenery. CSS and previous image assets were retained, and Downloads references were not accessed/uploaded.
- Local check, 87 tests, static build, release verification, and diff checks passed. The main agent's preview confirmed the relaxed wrist/arm and preserved expression/scenery. Production baseline staging check, normal-TLS production-content build, staging `verifyRelease`, and final immutable-release `verifyRelease` passed.
- Full manifest comparison allowed only `generatedAt` and `home.heroImage` to differ; all other fields were identical. Hero dimensions remain 1672×941.
- Backed up/rechecked the generator and previous pointer, synchronized only the generated JPEG and single-line generator patch using temporary-file renames, then activated with guarded atomic `ln -s` / `mv -Tf`. API stayed active; no service restart or nginx reload.
- Public Home, Blog, Photos, Lab, About, admin entry, Mysterious Space, and API session returned 200 with expected MIME types/session JSON. JS `index.85e6c8b6.js`, unchanged CSS, the fallback JPEG, all six AVIF/WebP sizes, and a production media thumbnail returned 200. Hero hash `746bd76875` matched the new source.
- Live browser checks at 390px and 1440px confirmed successful hero decode, the naturally resting right hand, and retained expression/gaze. Screenshots: [mobile](../output/playwright/production-fox-relaxed-mobile.png), [desktop](../output/playwright/production-fox-relaxed-desktop.png). No rollback needed.

Relaxed-hand static rollback:

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-home-fox-090730-dirty current.rollback-home-fox-relaxed; mv -Tf current.rollback-home-fox-relaxed current'
```

Restore `scripts/generate-public-data.ts` from `/var/www/cirno11/backups/20261022-home-fox-relaxed-091650-dirty/` for persistent-source rollback. Preserve content, secrets, and previous image assets; the unused new JPEG may remain archived.

## Final approved illustration: Hands resting in lap

- User explicitly approved the final preview with “就这样吧”.
- Active release: `/var/www/cirno11/releases/20261022-home-fox-final-104600-dirty`.
- Immediate previous / rollback: `/var/www/cirno11/releases/20261022-home-fox-relaxed-091650-dirty`.
- Staging and backups use the matching task directory under `/var/www/cirno11/staging/` and `/var/www/cirno11/backups/`.
- Added only `src/client/assets/home-window-fox-lap-preview.jpg` (approved final despite its filename) and patched the production-baseline generator's source filename from `home-window-fox-relaxed.jpg` to this file. Hands rest in the character's lap, obscured by the table. CSS and previous images remain intact.
- Local check, 87 tests, build, release verification, and diff checks passed; local desktop/mobile visual review confirmed the complete approved illustration. Production baseline staging check, normal-TLS production-content build, staging verification, and final immutable-release verification all passed.
- Complete manifest comparison found only `generatedAt` and `home.heroImage` changed; dimensions remain 1672×941. All content, photos, games, and other frontend adjustments were preserved.
- Backed up/rechecked the previous generator and release pointer, synchronized only the new generated JPEG and generator single-line patch using temporary-file renames, and activated via guarded atomic `ln -s` / `mv -Tf`. API stayed active; no restart or nginx reload.
- Public Home, Blog, Photos, Lab, About, admin entry, Mysterious Space, and API session returned 200 with expected MIME types/session JSON. JS `index.7a858b91.js`, unchanged CSS, a production WebP thumbnail, and the hero JPEG plus all six AVIF/WebP variants returned 200. Hero source hash `e48d6a3dc7` matched the approved JPEG.
- Live 390px/1440px browser acceptance confirmed the approved lap/hidden-hands illustration loaded successfully and the full character remained visible. Screenshots: [mobile](../output/playwright/production-fox-final-mobile.png), [desktop](../output/playwright/production-fox-final-desktop.png). No rollback needed.

Final-image static rollback:

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-home-fox-relaxed-091650-dirty current.rollback-home-fox-final; mv -Tf current.rollback-home-fox-final current'
```

Restore `scripts/generate-public-data.ts` from `/var/www/cirno11/backups/20261022-home-fox-final-104600-dirty/` for persistent-source rollback; the unused final JPEG may remain archived. Preserve production data/secrets and revalidate routes, API, and media.
