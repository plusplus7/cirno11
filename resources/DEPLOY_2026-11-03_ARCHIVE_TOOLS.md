# 2026-11-03 Archive tools deployment

- Target: `admin@plusplus7.com`, `https://plusplus7.com`.
- Active release: `/var/www/cirno11/releases/20261103-archive-tools-dirty`.
- Rollback: `/var/www/cirno11/releases/20261022-header-avatar-115120-dirty`.
- Local HEAD: `add56f02505570c6eb3dd605ebfa77ec85577455` plus uncommitted UI changes; explicitly a dirty deployment.

## Execution and checks

Local npm was unavailable. Copied production app into isolated staging under `/var/www/cirno11/staging/20261103-archive-tools-dirty`, linked existing dependencies, and uploaded only `src/client/App.tsx` and `src/client/styles/app.css`. Production content and secrets stayed on-server.

- Candidate `npm run check`, `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static`, and `verifyRelease` passed; verification repeated on immutable release.
- Production app lacks tests and has older backend source. Running current repository tests against this older source yielded 81/87 passes (including an obsolete rediscovery expectation); no backend changes were deployed. Uploaded complete local source and corrected test to a separate `20261103-local-validation` staging directory: type check and all 13 files / 87 tests passed.
- Candidate manifest equals previous release after excluding `generatedAt` and the expected `home.dateBasis` date advance. Published content and hero unchanged.
- Backed up the two app source files and previous pointer under `/var/www/cirno11/backups/20261103-archive-tools-dirty/`. Copied verified dist into immutable release, synchronized the two app source files with temporary-file renames, then ran `ln -s "$release" current.archive-next` and `mv -Tf current.archive-next current`.
- No API restart, nginx reload/configuration change or production content mutation.

## Public verification

Home (cache-busted), Blog, Photos, Lab, About, admin entry, API session, current JS/CSS and published media returned 200. Session endpoint returned Express JSON. Current public bundle contains compact condition-summary UI and no rediscovery title marker. Assets: `index.03490286.js`, `index.ba8a929e.css`.

Browser host was unavailable; responsive screenshot and interactive browser acceptance remain unverified.

## Rollback

```sh
ssh admin@plusplus7.com 'set -eu; cd /var/www/cirno11; ln -s /var/www/cirno11/releases/20261022-header-avatar-115120-dirty current.rollback-archive; mv -Tf current.rollback-archive current'
```

For persistent source rollback, restore `src/client/App.tsx` and `src/client/styles/app.css` from `/var/www/cirno11/backups/20261103-archive-tools-dirty/` using temporary-file renames; preserve content and secrets. Revalidate public routes, API and media.
