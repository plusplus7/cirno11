# 2026-10-22 Home illustration and About spacing deployment

- User explicitly requested production deployment of the reviewed frontend changes.
- Target: `https://plusplus7.com`, SSH `admin@plusplus7.com`.
- Active release: `/var/www/cirno11/releases/20261022-ui-refinements-083930-dirty`.
- Previous / rollback release: `/var/www/cirno11/releases/20261022-mysterious-space-082146-dirty`.
- Staging: `/var/www/cirno11/staging/20261022-ui-refinements-083930-dirty`.
- Backups: `/var/www/cirno11/backups/20261022-ui-refinements-083930-dirty`.
- Local HEAD: `f99dd1c03b4e58033a35717588f286220985bcb4`, plus reviewed uncommitted changes. This is a dirty deployment, not a build of HEAD alone.

## Scope and commands

The Home introduction now uses the existing AI illustration from `data.home.heroImage`. About body dividers were removed and section spacing increased. Compared production and local source before deployment; only `src/client/App.tsx` and `src/client/styles/app.css` needed synchronization.

1. SSH preflight checked `readlink current`, Node `22.12.0`, npm `10.9.0`, and `systemctl is-active cirno11-api.service` (`active`).
2. Copied the production app to isolated staging with `tar --exclude=./node_modules --exclude=./dist --exclude=./.git`, linked existing dependencies, and uploaded only the two reviewed frontend files. Production environment and content stayed on the server.
3. Ran staging `npm run check`, `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static` with `NODE_TLS_REJECT_UNAUTHORIZED` unset, and `verifyRelease('./dist')`. All passed. Main agent had already run local check, 87 tests, static build, and release verification successfully.
4. Compared every production manifest field except `generatedAt` using `assert.deepEqual`: all unchanged, including 36 posts, 11 photos, About, home metadata, and the Mysterious Space migration.
5. Copied verified `dist` to the new immutable release using `cp -a`, then repeated `verifyRelease` against the final release. Confirmed the original production files and active pointer still matched the preflight backups.
6. Backed up the two persistent app source files and previous release pointer. Replaced the app source files through temporary-file renames so future admin publishing retains the changes.
7. Activated with `ln -s <release> current.<task>` followed by `mv -Tf current.<task> current`. API stayed active; no API restart, nginx configuration change, or reload was needed.

## Acceptance

- HTTPS `/`, `/blog`, `/photos`, `/lab`, `/about`, `/plusplus7_admin_portal`, and `/lab/mysterious_space/`: 200 HTML.
- `/api/session`: 200 with expected unauthenticated Express JSON.
- JS `lib-react.5222ab36.js` and `index.e380d17f.js`, CSS `index.4fa1a158.css`: 200 with correct MIME types. Main JS contains the introduction and hero model, with the former masthead-photo branch absent; CSS contains the About adjustment.
- A production media thumbnail: 200 `image/webp`, 55,986 bytes. Hero illustration: 200 `image/jpeg`, 291,079 bytes.
- Main agent's public browser acceptance: desktop Home at 1440px displays the original four-panel AI illustration; mobile About at 390px has no body divider lines and uses whitespace grouping. Production text remains intact.
- Screenshots: [Home desktop](../output/playwright/production-home-illustration-desktop.png), [About mobile](../output/playwright/production-about-refined-mobile.png).
- No production content mutations or admin publish actions were performed; no rollback needed.

## Rollback

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-mysterious-space-082146-dirty current.rollback-ui-refinements; mv -Tf current.rollback-ui-refinements current'
```

For a full persistent-source rollback, restore `src/client/App.tsx` and `src/client/styles/app.css` from the backup directory above to the matching paths under `/var/www/cirno11/app`, using temporary-file renames. Preserve current content and secrets. Revalidate public routes, API, and media. Keep the failed release and backups for investigation.

## Followup: Home article covers below text

- Active release: `/var/www/cirno11/releases/20261022-home-cover-order-084430-dirty`.
- Immediate previous / rollback release: `/var/www/cirno11/releases/20261022-ui-refinements-083930-dirty`.
- Staging and backups use `20261022-home-cover-order-084430-dirty` under their respective directories.
- Moved Home lead, supporting, and rediscovery article covers below the text. Added cover top spacing and updated the supporting excerpt selector for the new order. Other pages were not changed.
- Local check, all 87 tests, and `git diff --check` passed. Production baseline staging check, production-content build with normal TLS, and `verifyRelease` against both staging and immutable final release passed.
- All production manifest fields except `generatedAt` remained identical. Only `App.tsx` and `app.css` were backed up and synchronized into the persistent production app. Activated with the same guarded atomic symlink switch. API remained active; no restart or nginx reload.
- Public `/`, `/blog`, `/photos`, `/lab`, `/about`, admin entry, Mysterious Space, and `/api/session` all returned 200 with expected types and session JSON. New JS `index.3d56c51a.js` and CSS `index.9bc41a9f.css` returned 200. Production media and original AI illustration remain available.
- Public browser acceptance at 390px and 1440px confirmed the lead date, title, excerpt, and tags all precede its successfully decoded cover. Screenshots: [mobile](../output/playwright/production-home-cover-below-mobile.png), [desktop](../output/playwright/production-home-cover-below-desktop.png).

Followup static rollback:

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-ui-refinements-083930-dirty current.rollback-home-cover-order; mv -Tf current.rollback-home-cover-order current'
```

Restore the same two source paths from `/var/www/cirno11/backups/20261022-home-cover-order-084430-dirty/src/client/` if persistent app source also needs rolling back.

## Followup: Sidebar dividers

- Active release: `/var/www/cirno11/releases/20261022-sidebar-spacing-084800-dirty`.
- Immediate previous / rollback release: `/var/www/cirno11/releases/20261022-home-cover-order-084430-dirty`.
- Staging and backups use `20261022-sidebar-spacing-084800-dirty` under their respective directories.
- Removed sidebar profile/group top borders, profile-link bottom borders, and statistic-row top borders; retained the mobile sidebar/content boundary and navigation hit areas. Only `src/client/styles/app.css` differed from production and was synchronized.
- Main agent's local check, 87 tests, and `git diff --check` passed. Production baseline staging `npm run check`, production-content `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static` with normal TLS, and `verifyRelease` against staging and final release passed.
- All production manifest fields except `generatedAt` remained identical. Backed up the old stylesheet and active pointer, rechecked they had not changed, replaced the persistent app stylesheet by temporary-file rename, and activated the immutable release with `ln -s` / `mv -Tf`. API stayed active; no restart or nginx reload.
- Public Home, Blog, Photos, Lab, About, admin entry, Mysterious Space, and API session all returned 200 with expected MIME types/session JSON. New JS `index.2915ef63.js` and CSS `index.28105776.css`, a published WebP thumbnail, and the AI hero image all returned 200.
- Public browser acceptance at 1440px and 390px confirmed no internal sidebar rules and normal layout. Screenshots: [desktop](../output/playwright/production-sidebar-desktop.png), [mobile](../output/playwright/production-sidebar-mobile.png). No rollback needed.

Sidebar static rollback:

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-home-cover-order-084430-dirty current.rollback-sidebar-spacing; mv -Tf current.rollback-sidebar-spacing current'
```

Restore `src/client/styles/app.css` from `/var/www/cirno11/backups/20261022-sidebar-spacing-084800-dirty/` for persistent-source rollback. Keep production content and secrets intact.
