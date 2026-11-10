# Loading optimization: SRE preflight and operator handoff

This resource supports `openspec/changes/archive/2026-11-09-optimize-home-and-carriage-loading`, especially tasks1.2,5.1–5.2 and6.x. It is an operation plan and test record, **not a completed production deployment**. Do not execute apply/reload before the main agent accepts the application candidate and coordinates cutover.

## Confirmed read-only preflight (2026-11-07)

- SSH `admin@plusplus7.com` works. Active static pointer: `/var/www/cirno11/releases/20261106-carriage-095200-dirty`.
- nginx1.14.1 has `--with-http_v2_module`; no package or OS upgrade is needed for this change. Direct TLS ALPN currently selects `http/1.1` with both h2 and http/1.1 offered.
- Primary HTTPS vhost is embedded in `/etc/nginx/nginx.conf`, currently `listen 443 ssl;`. This is a RHEL-style installation; `/etc/nginx/sites-enabled` does not exist. `/etc/nginx/conf.d/kyrinbox.conf` serves an unrelated site and must not be changed. The other main-file42376 proxy also stays unchanged.
- Global gzip is already enabled. `/static/` already has one-year immutable policy. Main HTML/data, `/generated/`, mutable media and API responses lack the new explicit policies.
- `cirno11-api.service`: active, PID14767 at inspection, `Restart=on-failure`, useradmin, working directory `/var/www/cirno11/app`, runtime `/var/www/cirno11/node-v22.12.0-linux-x64/bin/node --import tsx src/server/index.ts`. Listener is `127.0.0.1:4000`, with no4010 staging listener. Re-resolve the PID before any future supervised restart.
- Publish state is succeeded, activeReleaseId `20261106-carriage-095200-dirty`; no pending job. Writable persistent data: `/var/www/cirno11/media`, `/var/www/cirno11/owner` (0700), `/var/www/cirno11/releases/.publish`. Preserve `.env`, GitHub source, published content and `/var/www/cirno11/owner/carriage-map.json` if present.

## Actual privilege blocker

`admin` has no write access to root-owned `/etc/nginx/nginx.conf` or `/etc/nginx/conf.d`.

- `sudo -n -l`: `sudo: a password is required`.
- `sudo -n /usr/sbin/nginx -t`: same rejection.
- Unprivileged `nginx -t`: cannot open nginx error log and cannot read the Let's Encrypt certificate; test fails before configuration acceptance.

A root/sudo-capable operator must review/apply the prepared primary-vhost change, run nginx validation and reload, and remain available for configuration rollback. This is required for task5.1 and the complete rollout; successful frontend upload cannot substitute for it. Do not bypass privileges, weaken certificate permissions, change DNS, replace system nginx or silently omit HTTP/2.

## Prepared local artifacts

- `scripts/ops/nginx-loading.py`: Python3.6+ primary-vhost planner, root-only apply and drift-guarded rollback.
- `scripts/ops/test_nginx_loading.py`:11 fixture/filesystem tests; includes a sanitized real production layout, unchanged other vhosts/global settings, idempotence, input drift, failed validation and reload rollback.
- `scripts/ops/verify-loading-host.mjs`: read-only actual TLS h2/http1 negotiation, actual HTTP/2 home request and public route/header checks. Optional owner-cookie input is read from an environment variable and never printed.
- `scripts/ops/test-loading-host.mjs`:3 tests for content-addressed path matching and private/stable/mutable cache requirements.
- `docs/nginx.conf.example`: updated template, not the real production configuration.
- `scripts/ops/api-maintenance.sh`: shared ingress/drain/process exclusion helpers; source only from a transaction with cleanup trap installed.
- `scripts/ops/activate-loading.sh` and `scripts/ops/rollback-loading.sh`: reviewed concrete operations for release20261107-loading-144402-dirty; not general scripts to run against other releases. They require staged accepted-candidate/config markers and exact baseline pointers.
- `scripts/ops/test_api_maintenance.py`: Linux-only tests with disposable child processes; never targets production service PIDs.
- Local ignored snapshot/diff: `output/deploy/20261107-loading-preflight/nginx.original.conf`, `nginx.candidate.conf`, `nginx.diff`. Original SHA256 `a647d5449da035ed3cda05fca7f29c1a2e6f5ac83dbf80cb8357d2a72cc5c050`; initial reviewed candidate SHA256 `31912f2e102aa1d7bd57c229b93161fc74d84c644e8d9dca962c7070fb9ec705`. Regenerate hashes after any config/tool change; these are historical preflight values.

Run local checks:

```sh
python3 scripts/ops/test_nginx_loading.py
node --test scripts/ops/test-loading-host.mjs
```

## Policy and patch scope

The planner parses nginx blocks/quoted strings/comments and selects exactly one `server_name plusplus7.com` server with SSL443. It fails closed for missing/ambiguous required locations. Outside that server, input bytes are preserved. It retains upload100m, root/current, existing media alias, API proxy/headers, global TLS and unrelated virtual hosts. Existing server-level non-cache headers are carried into newly header-bearing locations so adding Cache-Control does not drop inherited HSTS.

Within this server it adds443`http2`, `gzip_vary on`, API `private, no-store` with proxy cache disabled, stable HTML/data `no-cache`, and mutable media `public, max-age=3600, must-revalidate`. The immutable generated matcher accepts only:

- `/generated/images/home-entry-<10hex>[-width].avif|webp|jpg`
- `/generated/carriage/photos/<64hex>.webp`
- `/generated/covers/<20hex>-<width>.avif|webp|jpg`

Other `/generated/` names revalidate; do not use `^~ /generated/` because it would prevent the hash regex from running. Successful hashed assets retain one-year caching. Error responses do not gain a long immutable policy. Stable owner/session/API responses use no-store even for401/errors. Existing static hashed bundles and gzip remain intact. Previously fresh browser-cache entries can outlive the new policy until their old freshness period expires; a rollout cannot retroactively change stored headers.

## Operator plan/apply (only after coordinated candidate acceptance)

SRE transfers the reviewed script and candidate app through normal staging. Example stage: `/var/www/cirno11/staging/<release>/ops/`. Operator must verify the script/diff and retain the exact operation results. Do not edit the live file with a blind sed command or install the example template.

On the server, planning is read-only with respect to the live config and can run as admin:

```sh
python3 /var/www/cirno11/staging/<release>/ops/nginx-loading.py plan \
  --source /etc/nginx/nginx.conf \
  --candidate /var/www/cirno11/staging/<release>/nginx.candidate.conf
```

Review that diff against the actual current file and use the freshly printed hashes. An existing-source drift stops application. The privileged operator must also verify the reviewed script SHA256, then install that exact script into a root-owned0700 directory before executing it; do not run a mutable admin-owned staging script directly as root. For example, as root, create `/root/cirno11-ops/<release>/`, install the reviewed file there with0700 permissions, and verify its hash again. With real root privilege, execute:

```sh
sudo python3 /root/cirno11-ops/<release>/nginx-loading.py apply \
  --source /etc/nginx/nginx.conf \
  --backup-dir /root/cirno11-ops/<release>/nginx-backup \
  --expected-source-sha <reviewed-source-sha256> \
  --expected-candidate-sha <reviewed-candidate-sha256>
```

Keep the root configuration backup inside the same root-owned tree, not below an admin-writable parent, so a later privileged rollback never trusts replaceable backup state.

`apply` generates the reviewed patch again, creates a fresh0700 backup directory with original config/hash state, writes a root-owned temporary candidate in the config directory, runs `/usr/sbin/nginx -t -c <temporary-candidate>`, atomically replaces the live file, then runs `/usr/sbin/nginx -s reload`. Validation failure leaves the live file untouched. A failed reload restores the previous file, validates it and attempts its reload before returning failure. Any restore/reload failure needs immediate operator handling; never report success from the copy alone.

## Public verification

After activation/reload:

```sh
node scripts/ops/verify-loading-host.mjs \
  --base https://plusplus7.com \
  --output output/deploy/<release>/hosting-verification.json
```

The output directory must already exist. The checker requires h2, HTTP/1.1 compatibility, correct HTML/data/API/media/generated cache headers, gzip and Vary on a real text asset. It samples actual generated cover/home/carriage and media paths from public data without copying signed URLs into reports. If owner read verification is needed, provide an already authenticated session cookie via an environment variable and `--owner-cookie-env <VARIABLE_NAME>`; do not paste tokens into arguments or commit them. An empty cookie variable fails rather than logging in or altering content. Main agent additionally verifies actual browser h2/preload deduplication/visual/performance gates; this header checker does not replace those gates.

## Rollback

Retain the optimization-preceding static pointer above and take a new complete current-app backup at actual cutover. Preserve publish-state backup and all persistent content/media/map paths.

Config rollback after a successful apply requires the root operator:

```sh
sudo python3 /root/cirno11-ops/<release>/nginx-loading.py rollback \
  --source /etc/nginx/nginx.conf \
  --backup-dir /root/cirno11-ops/<release>/nginx-backup
```

Rollback verifies current candidate hash and original backup hash/path, tests the original as a root-owned temporary file, restores it atomically and reloads. If config drifted after this release, it refuses an automatic overwrite and requires explicit operator review. Coordinate application/static pointer/publish-state rollback from the deployment record; preserve `.env`, `/media`, owner-map data and unrelated services. Recheck public routes, API/session/auth, media, active pointer and actual negotiated transport after recovery.


## Exclusive API maintenance during application cutover

A review identified that checking `pending` while the old API remained live could race with a newly accepted publish. Activation and rollback now require API exclusion before any publish-state snapshot or mutation. The primary nginx API location checks the otherwise absent, nginx-readable `/var/www/cirno11/.api-maintenance` flag with `open_file_cache off`; when present every API route returns503 with `private, no-store`. The flag is outside the0700 owner directory and outside the static root. Only the transaction that created the flag removes it; an existing flag aborts the transaction.

`scripts/ops/api-maintenance.sh` verifies public GET session and POST publish both return503, then observes zero established TCP connections with source or destination port4000 on two successive samples. Any connection that does not drain within30 samples aborts. It verifies the service PID and cwd, confirms WatchdogUSec=0 and RuntimeMaxUSec=infinity, sends SIGSTOP, verifies kernel process stateT, rechecks zero sockets, then rejects any persisted pending publish. Only after these checks can activation snapshot state or change app/static pointers. A pending job causes resume and abort; never overwrite it. Existing build children cannot activate through a stopped parent, and a pending build is always rejected. Systemd restarts only after the transaction kills the verified stopped parent following the app/pointer swap.

The maintenance guard remains through direct loopback health and owner read checks of the new API. It is removed only after a healthy service is proved. Abort before mutation resumes the old process; failures during restoration keep the guard if health cannot be proved and require operator recovery. Rollback uses the same exclusion before restoring state. Do not remove the flag manually until the active API, app cwd, static pointer and publish state have been checked together.

Run `python3 scripts/ops/test_api_maintenance.py` on Linux: six integration tests mock only network/systemd discovery and exercise actual STOP/CONT on disposable child processes, including pending-job, busy-socket, failed public guard, failed reopening and other-operator cases. They skip on macOS because `/proc` is required. They never signal the production API. The target host's actual service watchdog is disabled and runtime unlimited; recheck at every transaction.


## Applied production outcome

The authorized operator applied the reviewed tool for release20261107-loading-144402-dirty on2026-11-07; nginx validated and reloaded successfully. Actual config SHA is `4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299`. SRE verified actual h2/home200, HTTP/1.1 compatibility, private API caching, stable304 revalidation, hashed one-year caching, bounded media caching and gzip/Vary. The guarded application cutover succeeded; the maintenance flag is absent and temporary4010 listener stopped. Admin still has no unattended sudo; future root config rollback uses the retained root operator/tool/backup, not a privilege bypass. See the actual [deployment record](DEPLOY_2026-11-07_LOADING.md) for commands, evidence and rollback order.


The subsequent [2026-11-08 recovery correction](DEPLOY_2026-11-08_LOADING_RECOVERY.md) reused this exact nginx configuration and guarded transaction. Its current app/static release is20261108-loading-recovery-002412-dirty; no further privileged configuration operation was needed. The earlier failed public measurement set remains retained; the successor record now includes accepted exclusive public V2 results (25/25 successful cases), explicit timing variance and the supplementary deferred-snow injection caveat.
