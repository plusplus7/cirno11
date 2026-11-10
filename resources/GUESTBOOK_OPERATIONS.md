# Guestbook operations

2026-11-10: the owner explicitly authorized SRE deployment and execution of its
root scripts. Authorized SSH/root preparation and actual target validation have
now occurred; this is no longer a local-only candidate. Public cutover status and
exact executed/rollback paths are recorded in
[the deployment record](DEPLOY_2026-11-10_GUESTBOOK.md). Anonymous submissions
were initially closed. The owner subsequently explicitly approved controlled
activation using the existing secret before real-widget/device acceptance; see
the deployment record. Outstanding acceptance stays incomplete and verification
continues to fail closed.
No skill or older candidate wording requests the same deployment permission again.

## Reviewable candidate files

- `scripts/ops/guestbook.service`: dedicated unprivileged identity, read-only
  filesystem, private temporary directory, persistent data directory only,
  128 MiB memory, 25% CPU, 32 tasks, 256 descriptors; root-owned prestart helper.
- `scripts/ops/guestbook-resources.py`: actual kernel cgroup readiness gate;
  optional root-only `enforce` mode tightens only the exact guestbook service's
  v1 RAM+swap combined limit. No parent, sibling, global swap or host cgroup change.
- `scripts/ops/guestbook-preflight.py`: read-only runtime, ABI/libc, disk/inodes,
  data mode/owner and running PID kernel-limit inventory. Missing inputs fail.
- `scripts/ops/guestbook.env.example`: isolated environment contract, no secrets.
- `scripts/ops/guestbook-nginx-{http,server}.conf`: additive includes for only the
  existing blog vhost; port 4001, 16 KiB body, connection/request limits, bounded
  proxy timeouts, no-store, no forwarding owner credentials. Only `X-Real-IP`
  overwritten from `$remote_addr` is trusted by the service; XFF is overwritten
  too, and `Forwarded` is cleared. No CDN chain is assumed.
- `scripts/ops/guestbook-csp.patch.example`: exact two-source amendment template,
  not an automatically applicable production patch. The 2026-11-10 deployment
  record contains the actual inventoried nginx1.14.1 diff and CSP acceptance;
  future deployments must repeat exact live inventory rather than reuse it blindly.

The nginx snippets do not replace `nginx.conf`, TLS, existing root, `/api/` owner
proxy, `/media/`, cache policy or any other vhost. Review a diff against a saved,
root-private `nginx -T` output before installation. Include the HTTP snippet once
inside `http {}`, and server snippet only in the `plusplus7.com` HTTPS server.
`/internal/guestbook` and its slash namespace always return 404. No bare
`/api/guestbook` fallback into the owner service is allowed. Prefix `^~` prevents
an existing regex location from stealing this namespace. Upstream private paths
cannot be selected through the public proxy. API access/error logs are discarded
at these locations to avoid raw IP/query retention; do not enable request-body
logging or externally collect raw headers. nginx 429 responses include bounded
Retry-After guidance; service-generated 429 retains its own header.

## Known platform facts and unresolved compatibility

Repository historical observations in [TRAFFIC_DIAGNOSTICS.md](TRAFFIC_DIAGNOSTICS.md)
show CentOS Linux 8, systemd239, legacy cgroup v1, 1 vCPU, about 808 MiB RAM and
20 GiB disk with only 1.2 GiB free in that observation. [DEPLOY.md](DEPLOY.md)
records a private Node and a currently shared physical owner dependency directory.
These are historical facts, not a fresh target inventory. Do not reuse, remove,
or point guestbook dependencies into that owner backup directory.

The candidate runtime path `/opt/cirno11-guestbook/node/bin/node` is deliberately
explicit and is not asserted to exist. Choose a dedicated runtime only after
checking the implementation's locked SQLite driver, Node requirement, module ABI,
architecture and glibc on an authorized target-compatible environment. Do not use
macOS node_modules or silently upgrade the system Node, OS or cgroup layout. The
Node/npm path must agree with `ExecStart` and PATH. `tsx` is currently a development
dependency: the dedicated runtime package needs it; `npm ci --omit=dev` alone does
not provide this entrypoint. Install/build dependencies in an isolated staging
environment matching the target, inspect lifecycle scripts, and make resulting
code/dependencies root-owned and immutable to the service identity. A successful
version print does not establish SQLite native binary compatibility; run the
actual database transaction/backup/restore spike with that exact binary.

Local Docker is native Linux aarch64. An attempted unprivileged CentOS8 image
execution failed `exec format error` (amd64 image). No binfmt repair, privileged
container, global Docker change or host reboot was attempted. That was an initial local-only limitation. The actual target systemd239 parser,
legacy v1 controls, native addon, process limits, transactions and isolated restore
were subsequently verified during the authorized deployment; see the deployment
record. Python fixtures alone still do not establish kernel enforcement.

## Dedicated user, filesystem and secrets — operator candidate

Only after separate authorization and path/identity conflict review, root operator
may create the system identity and directories (commands are review material):

```sh
useradd --system --user-group --home-dir /nonexistent --shell /sbin/nologin cirno11-guestbook
install -d -o cirno11-guestbook -g cirno11-guestbook -m 0700 /var/lib/cirno11-guestbook
install -d -o root -g root -m 0700 /etc/cirno11-guestbook
install -d -o root -g root -m 0755 /usr/local/libexec/cirno11
install -o root -g root -m 0644 scripts/ops/guestbook-resources.py /usr/local/libexec/cirno11/guestbook-resources.py
install -o root -g root -m 0644 scripts/ops/guestbook.service /etc/systemd/system/cirno11-guestbook.service
```

Do not blindly run `useradd` on an existing identity or overwrite an existing unit.
Stage a diff and preserve original metadata/config first. Runtime code lives in
`/var/www/cirno11/guestbook-app`, separate from owner `/app`; no symlinks into owner
source, `.env`, media or shared dependency backups. Root owns code, runtime and
helper; guestbook cannot modify them. Public `/current` and its release manifest
are readable/traversable with no write ACL. Check actual modes/ACLs, not merely
systemd directives: the identity must not read owner credentials, home directories
or modify static releases. Remove inherited group/ACL access if present only with
explicit operator authorization.

Production uses `/etc/cirno11-guestbook/config.json`, root:guest0640 under
root:guest0710. The unit passes only NODE_ENV/PATH/GUESTBOOK_CONFIG_FILE; it has
no secret EnvironmentFile. JSON values stay in a normal config object, never
process.env or child environments. Owner receives only its separate
`/etc/cirno11-guestbook-owner/service-key` root:admin0640 under root:admin0710,
pointed to by GUESTBOOK_SERVICE_KEY_FILE. Admin cannot read Turnstile/IP JSON;
guest cannot read the owner-specific key path. Never copy owner `.env` or print
private values. The old environment example is now nonsecret-only.
Use independent `GUESTBOOK_SERVICE_KEY` and `GUESTBOOK_IP_KEY`; only the owner API
and guestbook receive the service key. The guestbook receives no ADMIN_PASSWORD,
SESSION_SECRET, GitHub or Azure credentials or secret environment variables. Fill Turnstile values privately for
the exact hostname and public origin. No secret belongs in CLI arguments, shell
history, examples, nginx, a public release or review artifacts. Missing verification
configuration keeps anonymous writes unavailable. Keep submissions disabled
through the authenticated owner control until every enablement gate below passes,
unless the owner explicitly approves and records a controlled activation exception.
The 2026-11-10 exception accepts outstanding fresh-token/device samples only; it
does not bypass verification or reduce resource, isolation, backup or ingress checks.
SQLite file/WAL/backup modes must be 0600, directory 0700, with umask0077.

## Real resource readiness, including old cgroup

`MemoryMax`/`MemorySwapMax` text and `systemctl show` are not acceptance evidence.
The service has two prestart phases:

1. Root-owned fixed helper runs with systemd's `+` prefix. In exact
   `cirno11-guestbook.service` cgroups only, it checks existing hierarchical v1
   memory accounting and bounded RAM, then tightens that group's memsw to
   134217728 bytes if needed. It never increases an existing tighter cap. v2
   controls are left to systemd. No arguments or environment can select another
   service/path. Root must review this narrow privileged helper before installation.
2. The same helper runs read-only under the unprivileged identity and verifies
   actual memory/CPU/pids controller files. Any unavailable/unlimited/malformed
   controller or read/write failure refuses startup. Root prestart also verifies
   every control after enforcing memsw. Never bypass this gate to get a green unit.

v1 requires `memory.limit_in_bytes <= 134217728`,
`memory.memsw.limit_in_bytes <= 134217728`, `memory.use_hierarchy == 1`, positive
CPU quota/period ratio <=0.25 and pids<=32. This is **RAM+swap combined**, not
zero swap. `MemorySwapMax=0` alone does not implement it on v1. This guestbook
policy still needs operator acceptance/actual bounded target trial. v2 requires
`memory.max <=134217728`, `memory.swap.max ==0`, CPU<=25%, pids<=32. The guard
reads that process's real membership and controller mount mappings; unsupported
hybrid/subtree layouts refuse rather than guessing. No host cgroup migration,
global swapoff or OS upgrade is part of this change.

After authorization, validate unit parser first, then start while submissions
remain disabled. Inspect real running PID and execute read-only preflight:

```sh
systemd-analyze verify /etc/systemd/system/cirno11-guestbook.service
systemctl show cirno11-guestbook.service -p MainPID -p User -p Group -p ControlGroup -p MemoryCurrent -p TasksCurrent
python3 scripts/ops/guestbook-preflight.py --pid <actual-main-pid>
ss -ltnp
```

Save timestamped non-secret output, exact unit/helper hashes, full cgroup paths
and actual controller values. Confirm only `127.0.0.1:4001` listens (neither
`0.0.0.0` nor `::`) and 4001 has no public firewall mapping. Confirm owner API's
4000 listener is unchanged. Preflight is read-only and never creates directories,
changes limits, emits env, prints keys, enables service or probes public writes.
A green report covers only its stated inventory checks, not full readiness.

Run OOM/CPU/task exhaustion tests first in a dedicated isolated Linux environment
matching the actual target's systemd and cgroup. Do not inject OOM into the blog's
production process or shared Docker host; no privileged test on this workstation.
On the target, verify real process-group limits with a bounded disabled-write trial,
ordinary DB/backup workload, restart recovery and stable article/admin behavior.
Keep resource evidence for npm/tsx/Node and any child processes together. If
128MiB/32tasks cannot start the actual package, stop and revise reviewed budgets;
never silently remove controls. Check swap accounting support and control-group
termination on the old platform. Production activation is blocked until actual
v1 evidence exists; fixtures and the local v2 trial cannot substitute.

## Storage, log, backup and recovery budgets

Initial independent budgets, to be measured and reviewed on current free space:

| Resource | Budget/action |
| --- | --- |
| Live DB | 128 MiB logical page budget; 100,000 messages including tombstones |
| WAL | 64 MiB operational warning/stop-new-writes threshold; investigate checkpoint/busy readers; not implied by DB cap |
| Backup retention | Three consistent snapshots, up to 384 MiB at full DB budget |
| Temporary snapshot/restore | Reserve another 128 MiB; never overlap scheduled backup and restore |
| Logs | Unit stdout/stderr discarded; ingress guestbook logs discarded; optional reviewed sanitized operator logs total at most 20 MiB rotated |
| Free-space safety | Runtime refuses writes below 512 MiB free; initial provisioning needs >=1.25 GiB free for DB+WAL+3 snapshots+one temporary image+20MiB logs+512MiB reserve |
| Inodes | Preflight refuses fewer than 1024 available; monitor recurring checks |

WAL warning is an operator threshold, not a hard kernel disk quota. Do not claim
`journal_size_limit` caps an active WAL or truncate/delete a live WAL. Observe
actual bytes/free space and service refusal under isolated low-disk and long-reader
tests; close writes if a checkpoint is stuck or growth reaches the review budget.
512MiB runtime free-space check alone cannot reserve storage for three future
snapshots. No automatic deletion of public records, DB, WAL or old release data.
For a hard disk bound, a separately reviewed filesystem/project quota is needed;
this candidate does not claim one. Report root-disk pressure alongside the shared
blog, traffic diagnostics and backups. Standard output is intentionally discarded
rather than relying on unbounded or global journald settings. Diagnostic mode must
be separately budgeted and never log message text, raw IP, tokens or secrets.

Daily consistent backup command, from the dedicated installed code directory as
its service identity (with the approved explicit Node/npm PATH and same resource
controls). Parent directory is inside the private data root, mode0700:

```sh
npm run guestbook:backup -- /var/lib/cirno11-guestbook /var/lib/cirno11-guestbook/backups
npm run guestbook:restore -- /var/lib/cirno11-guestbook/backups/<verified-snapshot>.sqlite <NEW-empty-private-restore-root>
```

CLI uses SQLite's consistent backup API, rotates at most three completed snapshots,
and restore refuses an existing DB. Inspect the implementation's actual output
filename rather than guessing it. Do not `cp guestbook.sqlite` while live, copy
only WAL, use `immutable=1` on a live DB or serve backups from nginx. Schedule the
backup only after a resource-limited run proves measured duration, disk reserve,
permissions, rotation and failure recovery. The candidate deliberately installs
no unbounded cron. Root operator must install a reviewed daily timer with the
reviewed independent resource limits. Service128MiB/CPU25%/32tasks plus online
backup128MiB/CPU25%/32tasks explicitly permits aggregate256MiB/CPU50%/64tasks,
not128MiB total. The backup start gate requires MemAvailable>=384MiB,
free disk>=640MiB and diagnostics inactive/failed; it does not stop the guestbook.
The backup/restore CLI holds a shared kernel flock, publishes only verified
DELETE-mode single-file snapshots via pending→fsync→atomic rename, and rotates
only completed snapshots. Timer installation/enablement status is in the deployment
record; fixtures are not schedule evidence.
Same-disk backups do not cover host/disk loss; separately approve encrypted off-host
copy and retention before claiming disaster recovery.

Restore only into a newly created empty 0700 private directory, run integrity_check
and foreign_key_check, then verify actual threads/replies/article associations,
hidden/deleted states, settings, reports and restart persistence against recorded
expected IDs. The isolated restore is never the production data directory and is
not activated automatically. Migration requires closed submissions, an immediately
preceding verified backup, schema compatibility review and a successful isolated
restore. Application rollback never restores a stale snapshot over newer writes.
An incompatible schema requires a separately reviewed forward fix or data recovery
plan; keep all original data/WAL/backup/audit material.

## Activation checklist and rollback order

Before production activation, establish authorization for exact root/user commands,
new private runtime path, the real config diff and rollback files. Existing explicit
session authorization remains valid; do not request it again mechanically. Record original
current pointer, owner app runtime/physical dependency path, unit/nginx hashes,
CSP headers and every affected file's owner/mode. Do not change unrelated vhosts.

Enablement requires fresh platform/driver spike, verified real kernel controls,
least-privilege file-access tests, disk/inode budget, consistent backup/isolated
restore and daily schedule, then disabled-write loopback/public ingress probes.
Use private service key through a secret-safe request mechanism for internal
smoke (do not place it in `curl -H` command lines). Check unauthorized internal
requests return no private data, the public private namespace is 404, forged
headers cannot select the IP and oversized public requests are 413. Save
`nginx -t` result before any authorized reload, then compare unrelated vhosts,
owner session JSON, media, article routes and actual HTML CSP after reload.

Finally require a separately authorized preview with real Turnstile keys and exact
hostname/action, desktop/mobile/domestic-network/in-app-browser samples, bounded
failure/timeout retry preserving drafts, no-interaction zero-widget-load, no-store
moderation, and origin/session/CSRF management checks. Public key availability or
fixture success is not a real verification smoke. No production flood/load test.
Measure shared-host RAM+swap, CPU, task and disk headroom during ordinary workload.
Only then explicitly enable submissions through the owner control.

Rollback review order:

1. Close anonymous roots/replies/reports with authenticated owner control; if
   unreachable, cut only guestbook public ingress with an approved 503 location.
2. Restore saved guestbook-specific nginx/CSP changes and frontend/owner code
   using reviewed previous versions; preserve other vhosts and existing static
   root. `nginx -t` must succeed before an authorized reload. Removing the
   guestbook include returns public namespace behavior to the prior application.
3. Stop/disable only `cirno11-guestbook.service` after authorized transition.
   Restore its prior unit/helper if applicable and daemon-reload only if required.
4. Preserve `/var/lib/cirno11-guestbook`, SQLite/WAL, backups and audit material.
   No automatic data restore, schema downgrade, directory removal or runtime
   dependency cleanup. Never remove the owner's shared dependency backup.
5. Verify public `/`, `/blog`, two articles, `/photos`, `/lab`, admin/session and
   media; guestbook shows unavailable without blocking article text. Record actual
   active release, failed candidate, retained data and remaining recovery plan.

## Local evidence and reproduction

```sh
python3 -m unittest discover -s scripts/ops -p 'test_guestbook_*.py'
GUESTBOOK_DOCKER_TESTS=1 python3 -m unittest discover -s scripts/ops -p 'test_guestbook_*.py'
```

The opt-in run uses disposable unprivileged `python:3.11-slim` and
`nginx:1.28-alpine` containers only (nginx image digest at execution:
`sha256:a8b39bd9cf0f83869a2162827a0caf6137ddf759d50a171451b335cecc87d236`).
It validates real 16KiB rejection, overridden trusted headers and stripped
credentials, exact private namespace including encoded/traversal probes, another
vhost and original owner/article routes, loopback/non-published backend port,
429 retry guidance, actual cgroup v2 guard positive/negative paths, CPU throttling,
32-task refusal and a 256MiB allocation OOM in a disposable 128MiB container.
Fixture tests cover v1 combined limits, absent memsw/hierarchy, unlimited limits,
root-helper sibling isolation and read-only preflight refusal without side effects.
These tests use an echo backend to isolate nginx behavior; they do not establish
real SQLite/Turnstile behavior, target systemd239 syntax, production v1 enforcement,
live TLS/CSP, browser behavior, a running daily timer or network reachability.

运行时preflight只接受稳定版Node22≥22.12或24，要求Linux、匹配x64/arm64和有效ABI字段；这不证明SQLite二进制兼容。当前22项运维测试含隔离内核/ingress与版本拒绝场景通过，目标v1/原生驱动实际运行仍为上线门槛。

## Actual target lessons and namespace maintenance

The path `/var/www/cirno11/node-v22.12.0-linux-x64/bin/node` currently contains
root-owned Node22.23.4/ABI127, not the version in its directory name. The fixed
production service uses that verified executable directly with `--import tsx`;
`npm run`/shell/tsx CLI wrapping actually hit the32-task controller and aborted.
The direct process group passed at roughly40–60MiB and16tasks without raising
128MiB/CPU25%/32tasks. `LimitCORE=0` prevents full core files, but did not
prevent secret environment metadata in three startup records (`COREFILE=none`).
The private-file protocol and exact root-only archive containment below are both
required; do not treat the core limit alone as secret-log protection.

The published better-sqlite3@12.11.1 ABI127 prebuild requiredGLIBC2.29 and failed on
targetGLIBC2.28. The identical locked version was compiled with CentOS-signed
GCC11.2.1 and Python3.9.6 extracted only below staging, original node-gyp10.2,
and a temporary384MiB-combined/CPU25%/32task unit. No system compiler, Python,
Node, glibc or library was upgraded. Actual host loading after clearing all build
variables, SQLite3.53.2 disk transactions and isolated backup/restore passed.
NativeSHA256:`9a8138b46524fc3567d7d8a4bf0515d27f40995b490cc7a7a4bba2aef26a2a7e`.
Only the runtime dependencies, public TypeScript/CLI source and final native addon
are copied into root-owned runtime directories; no compiler/cache/secret/test DB.
Copied runtime dirs are0755, normal files/native.node0644 and executable bins0755;
preserving the builder's umask0077 artifact mode had correctly caused an initial
unprivileged Permission denied and was fixed before listener installation.

Legacy v1 leaves unrelated freezer/net_cls/cpuset controllers at `/`. The root
helper validates exact-unit membership only for the memory controller it writes;
CPU/pids are independently verified from actual membership/controller files.
`platform.libc_ver()` misread ELF symbol2.3.4; preflight now uses the running
libc's `os.confstr('CS_GNU_LIBC_VERSION')`, which reports2.28.

Eight historical owner.env copies were0644. They were not modified. The actual
unit masks every inventoried private old-app/staging/backup/archive/owner path,
plus `releases/.publish` and the planned new app-before path. A real service
mount-namespace check using UID988/GID982 and cleared supplementary groups denied
31.env copies and22archives, while current public manifest remained readable and
only private data writable. **After each owner app atomic rename/replace, restart
guestbook to rebuild its namespace and repeat the full credential/archive table.**
Add new top-level private copies/archives to the reviewed mask inventory; all new
env/secret-bearing archives should also be0600. Never bind current to a fixed old
release: dynamic realpath publication identity must keep working.

## Crash-metadata incident and forward privacy acceptance

The initial npm-wrapper aborts produced no core files, but systemd239 still copied
GUESTBOOK_SERVICE_KEY/GUESTBOOK_IP_KEY/TURNSTILE_SECRET_KEY from the startup
environment into root-only journal metadata even with RLIMIT_CORE0. Do not claim
LimitCORE0 suppresses crash environment metadata. Those3records were never public;
admin and guest identities could not read them. Their one8MiB journal was synced
and rotated without deletion, then only that closed archive was made root:root0600
with extra ACLs removed; payload SHA before/after remained identical. No log bytes
were deleted. Service/IP keys were regenerated. The Cloudflare secret has not been
rotated: its historical root-only archive copy remains confidential operator data.

Forward fix: production guest config is a bounded no-follow regular JSON file;
secret fields are forbidden in production env. The owner bridge also reads a
separate private file instead of an environment secret. Root prestart and
runtime/tsx/esbuild children therefore do not inherit these values. A real
isolated parent and child both loaded synthetic private config then intentionally
aborted; actual collector records had zero marker/secret-env values and no core
file. The real guestbook process was not crashed. Actual production /proc environ
contained only8nonsecret names; role/group read/write/list assertions passed.
Use the config JSON example plus these exact file modes, not the retired secret
EnvironmentFile recipe. No LD_PRELOAD, AOT, C helper, system core-pattern or global
coredump policy change was introduced.


2026-11-10 owner-approved controlled activation is now actual: public config
`enabled=true`/no-store, missing token400 and invalid token403 with no matching
test-message persistence; article/admin/session health passed. This supersedes
historical closed-state observations above. Task6.5 remains incomplete. Use the
owner's disable control, or the root-private `disable-anonymous.mjs` in the linked
deployment record, to immediately close new anonymous submissions without losing
existing messages. No verification bypass or Cloudflare secret rotation occurred.
