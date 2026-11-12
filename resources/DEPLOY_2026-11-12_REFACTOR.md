# 2026-11-12 client refactor deployment

Status: deployed as a dirty-worktree release after the owner explicitly requested trying deployment with the known timing result. **The frontend timing requirement did not pass and is not claimed to pass.** The 960-observation controlled comparison found 21 median and 14 repeatable-tail timing regressions. Bundle sizes and complete frontend transfer passed. Production currently has 15 photos, while the frozen local performance snapshot had 11; local timing evidence is not a production performance claim.

## Target and preflight

- Host: `admin@plusplus7.com`; root `/var/www/cirno11`; candidate `20261112-client-refactor-dirty`.
- Before cutover, SSH confirmed previous `current` `/var/www/cirno11/releases/20261110-160143`, Node22.23.4, both API and guestbook services active, publish job not pending, and roughly1.6GB free disk.
- The owner rebooted the VPS after SSH and HTTPS timed out. Fresh probes confirmed SSH and HTTPS restored, homepage200, API session JSON, API and guestbook active. The initial check process status after reboot was unknown; no process was killed based on guesswork.
- Full candidate source was copied into isolated staging from303 source/build files. Production `content/`, `config/`, `.env`, and generated `src/client/generated/site-data.json` stayed byte-identical to the live app through the final preactivation comparison. Production media/manifests were preserved;36 article IDs and article bodies,15 photo IDs and3 Lab tool IDs matched the built candidate. Production content differs from the local frozen timing snapshot.
- The prior physical app dependency tree did not contain `better-sqlite3`. Candidate dependencies are isolated as a symlink farm pointing to existing pinned production packages; only candidate `better-sqlite3` points to the existing guestbook installation, version12.11.1, ABI127. An in-memory native load passed. No package tree or installed dependency was changed.
- A first scoped overlay build failed because it omitted `src/shared/readingRadio.ts`. That stage was corrected with the complete source closure and rebuilt successfully. The earlier attempt to add a SQLite symlink through the production shared `node_modules` path was immediately reversed; the shared tree again has no such link. The isolated candidate was then rebuilt.

## Build and side-by-side checks

- Candidate production static build exited0 under Node heap limit384MB; system memory remained stable and swap usage remained small.
- `verifyRelease(candidate/dist)` passed. The candidate API ran only on loopback port4012 with an isolated publish ledger: `/api/session`200 unauthenticated JSON, unauthenticated release listing401, and unauthenticated publish POST401. No publish was triggered. The probe process was stopped after checking its PID and working directory.
- Local QA before deployment:54 files/462 tests, typecheck and format checks passed. The server-side candidate full TypeScript check was attempted before the owner reboot and its SSH execution result was lost; it is not claimed as a remote pass.

## Activation and verification

- Root-private backup: `/var/lib/cirno11-deploy/20261112-client-refactor-dirty/backup/` contains the prior application, publish state, previous release pointer and API unit snapshot. Previous app retained at `/var/www/cirno11/app-before-20261112-client-refactor-dirty`.
- Activation script hash: `d0629996c7c50ace49ef9f29453c0089de8ca7030d1511dd80d0718447e45494`. It rechecked current pointer, publish state, environment and generated source, stopped the API, moved the old app to its retained backup, installed the candidate, atomically switched `current`, updated the publish ledger atomically, restarted the API and waited for loopback health. It exited0.
- Actual cutover: `2026-11-12T10:27:11+08:00`. Active release: `/var/www/cirno11/releases/20261112-client-refactor-dirty`. API and guestbook active; temporary port4012 closed; about455MiB available memory after activation. No nginx reload was needed for the `current` symlink change.
- Public HTTP checks passed for `/`, `/blog`, `/photos`, `/lab`, `/plusplus7_admin_portal` and `/api/session`. The primary agent independently confirmed `/lab/reading-radio`, `/guestbook`, manifest, JS and CSS responses. The primary agent Chromium smoke rendered the home H1, article, photography, Lab and admin/password form with no page errors. This is startup/render smoke, not full interactive or performance acceptance.
- Performance acceptance remains open: the local refactor comparison is not a production-content match, and its timing gate failed. OpenSpec performance tasks remain unchecked.

## Rollback

Prepared root-owned guarded rollback script:

```sh
bash /var/lib/cirno11-deploy/20261112-client-refactor-dirty/rollback.sh
```

It checks the active release and unchanged post-activation publish-ledger hash before stopping the API, restores the retained app, previous static pointer and backed-up ledger, then waits for loopback API health. It refuses rollback if a newer publish changed the ledger. Script SHA-256: `9347b249327966d09073072e90064b8cf488ea551f7bd14313102ddaef3fa419`.
