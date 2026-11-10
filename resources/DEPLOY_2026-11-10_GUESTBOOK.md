# 2026-11-10 Unified guestbook deployment

Latest owner-authorized state: anonymous submissions were opened on 2026-11-10
after deployment, using the existing secret. Independent public Chromium confirmed
enabled=true, no paused-state notice, zero idle widget requests and real Turnstile
loading on field focus. No message was submitted; the short headless observation
did not establish a completed verification token. Actual token/replay and real
phone/domestic/in-app-browser acceptance remain incomplete task6.5.

Status: deployed and maintenance released successfully. Actual API/ingress/static
acceptance passed; anonymous submissions are now enabled by explicit owner-approved
controlled activation, with task6.5 still incomplete.
Actual public Chromium QA passed after cutover; see the final section below.

Scope: unified guestbook/backend/admin bridge, compact comment form and admin
button states, viewport-centered article text and fixed auto-hiding left outline.
Local branch `feature/unified-guestbook`, baseline
`48238e9aee1b75b0e46aaaea6db48287301a91dc`, dirty worktree. Candidate ID
`20261110-guestbook-072453-dirty`; deployed bytes are a reviewed scoped overlay
on actual production source, not simply the commit. The already committed but
undeployed reading-radio experiment is explicitly excluded. Owner package/lock,
content/config/private env prefix and physical dependency symlink are preserved.

## Authorization, inventory and space

The owner authorized SRE deployment/root script execution and provided the local
SSH key path. Only that key was used; no key contents were printed. Admin sudo
actually required a password. One subsequently authorized same-key root login
succeeded, so root operations used that channel. No DNS/Cloudflare widget change,
Docker daemon start, global toolchain install or OS/runtime upgrade occurred.

Actual target: CentOS8, x86_64, glibc2.28, systemd239, legacy cgroupv1,808MiB RAM.
Fixed Node `/var/www/cirno11/node-v22.12.0-linux-x64/bin/node` is actually22.23.4,
ABI127, root:root0755, SHA256
`94efd062ed066c1a0b332e18249859c905e920eeada5df55d24c99b919629a90`.
Parent directories are admin-owned0755; the guest identity cannot write them.

Root disk initially had744,644,608bytes free. The owner explicitly authorized only
old systemd journal reduction to about512MiB. Latest API/diagnostic evidence was
saved privately first. Executed `journalctl --vacuum-size=512M`, without rotation:
journal2,114,158,592→536,993,792bytes; released1,577,164,800bytes; free space rose
to2,321,809,408bytes. npm/cache/content/media/dependency/backups were not cleaned.
No permanent journald retention setting was changed.

## Actual native and isolation acceptance

Published better-sqlite3@12.11.1 prebuild failed because it requiredGLIBC2.29.
The same pinned version was built natively against target2.28 using signed CentOS
GCCtoolset11 packages and isolated Python39 packages extracted solely below the
new stage. RPM signatures/digests verified CentOS key8483c65d. GCC packages were
51,363,552compressed/133,588,054declared unpacked bytes; Python's declared unpacked
size32,907,295bytes. All manifests/origins/signatures are retained privately.

Temporary build unit:384MiB RAM+swap combined, CPU25%,32tasks, one make job,
900s deadline. Actual execution07:43:30→07:49:50UTC succeeded. Observed kernel
memsw peak400,687,104bytes stayed below402,653,184; the last observed sample is
not claimed as a final full-job peak after cgroup counters reset on exit.
Native addon SHA256
`9a8138b46524fc3567d7d8a4bf0515d27f40995b490cc7a7a4bba2aef26a2a7e`.
Cleared build environment, actual host load, SQLite3.53.2 transactions, readelf/ldd
and disk backup/restore passed. Root/runtime directories0755 and native.node0644
were required after the builder's umask0077 first caused Permission denied.

Initial npm-wrapper unit actually failed at32tasks; kernel logged `fork rejected
by pids controller`, exit134. Direct fixed Node `--import tsx` then ran with16tasks,
roughly40–60MiB, actual v1 memory=memsw134,217,728bytes, CPU25000/100000,pids32,
no restart and only127.0.0.1:4001. Owner4000 remained healthy. Core metadata for
three wrapper-child aborts showed `COREFILE=none`; new unit setsLimitCORE0.

Actual UID988/GID982 mount-namespace checks denied31owner.env copies and22archives,
including eight historical0644envs masked by exact paths. Runtime/current are
not writable, public manifest is readable, dedicated data is writable. Historic
env modes/content were not changed. Namespace verification must repeat after
owner-app rename and guestbook restart; dynamic current/release reading is retained.

## Fresh checks, content and backup

- Local Node22.12:425 tests/check initially passed; atomic backup follow-up has
  fresh427 tests/check in the implementation evidence. Isolated static build,
  full36-article preview, verifyRelease and real outline browser QA passed.
- Actual target owner candidate typecheck passed. Target31files381tests passed,
  with `loadingObserver.test.mjs` and `carriageMapLayout.test.ts` explicitly excluded
  because Chromium is absent. The initial full target run recorded those two
  unavailable suites, not a false full pass.
- Actual candidate build/verifyRelease passed;36 article HTML bodies/metadata,
  97inline image references,11photo records and map/scene equal the active release.
- Actual disk trial under128MiB retained3messages/2threads, source/reply associations,
  deletion/hidden states, report and closedsetting across reopen and consistent
  backup into a NEW isolated restore; integrity/FK passed. Group peak54,423,552bytes.
- Fixed atomic online backup unit ran four times successfully with the listener
  continuously200/closed, retaining three90,112-byte completed snapshots0600.
  Independent128MiB units allow explicit aggregate256MiB/CPU50%/64tasks, not128total;
  start gate requires384MiB available,640MiB disk and diagnostics not running.
- Actual host Python3.6-I stdlibfcntl on inherited Node fd: competing backup failed
  without losing three good snapshots; SIGKILL of only the test lock-holder group
  released it; next backup recovered pending+sidecars. DELETE single-file,
  integrity/FK and CLI restore of3records/closedsetting all passed.
- Actual owner candidate4010 probe passed anonymous401, session200, missingCSRF403,
  cross-origin403 and authenticated closed-management200 through the actual private
  service key. It used a cloned publish ledger and left no4010listener.

## Root operation summary and retained recovery material

Executed preparation includes: authorized journal vacuum; staged npm install with
lifecycle scripts disabled and separately verified native artifact acquisition;
CentOS RPM verify/extract (no rpm install); fixed temporary build unit/root helper;
dedicated system user/data/env/runtime creation; root-owned code mode reconcile;
actual service start/pids failure/direct-node fix; isolated DB trial; independent
online backup unit install and actual runs; secret-safe namespace/core metadata
checks. No other service/timer was restarted or repaired.

Root-private payload/backup: `/var/lib/cirno11-deploy/20261110-guestbook-072453-dirty/`.
Target stage: `/var/www/cirno11/staging/20261110-guestbook-072453-dirty/`.
Local ignored evidence: `output/deploy/20261110-guestbook-072453-dirty/`.
Transaction candidates: root-private `candidate/activate.sh` and `candidate/rollback.sh`.
They require final reviewed hooks and sealed source/content/config/env/ledger/static
hashes; use maintenance/drain/no-pending exclusion and recheck under freeze. New
and old content-hashed static assets are unioned without overwriting HTML/data/generated.
Rollback never restores an old guestbook DB/WAL/backup over newer records.

The prior release remains available at
`/var/www/cirno11/releases/20261109-traffic-geo-api-041444` for rollback.
Its physical dependencies remain
`/var/www/cirno11/app-before-20261109-traffic-geo-api-041444/node_modules` and must
not be removed as an idle backup. Failed traffic diagnostics `invalid-input` was
observed independently; its existing active/waiting hourly timer was not modified.

Real Turnstile token/hostname/action/replay and domestic phone/in-app-browser
acceptance remain open task6.5. Public sitekey is configured; secret validity alone
is not real token success. Anonymous submissions remain closed after this
deployment; fixtures and dummy-token probes are not device or production evidence.

## Final privacy correction before public cutover

The3wrapper abort records did contain secret environment metadata despite
COREFILEnone/RLIMIT0. Only root could read them, not admin or guest. After explicit
incident-containment authorization, `journalctl --sync; journalctl --rotate`
closed the containing8MiB system journal without deleting records. Only
`system@97e77e47f9644924a2677a6f7a8a4099-0000000000335d8d-00065fd7682630b2.journal`
was changed fromroot:systemd-journal0640+adm/wheelACL to root:root0600/no extra ACL.
PayloadSHA256remained
`f0d677576821ae3c6cd04d2e9786633684a9c10f722957d506d9c2c1ee4d2f39`.
New current journal and every other archive kept normal policy. Historical
Cloudflare secret was not rotated and remains in this root-only retained archive;
new independent service/IP keys invalidate their earlier journal copies.

Production now reads9stringconfig fields directly from root:guest0640 JSON in
root:guest0710, never assigns them toprocess.env, and passes only a nonsecret
GUESTBOOK_CONFIG_FILEpointer. Owner gets a separate root:admin0640 service-key in
root:admin0710 viaGUESTBOOK_SERVICE_KEY_FILE; guest JSON's Turnstile/IP fields are
not readable byadmin. ActualproductionPID38632 initially had8nonsecret envnames
and0forbidden fields. Fouridentity/file-role checks anddirectoryread/write denials
passed. An independently bounded synthetic parentPID38867 andchild38927 both
loaded markerconfig beforeSIGABRT; actualcollector markerCount0, forbiddenenv0,
RLIMIT0/COREFILEnone andfilesystemnocoreassertions passed. No actualservice crash,
C/preload/AOT/globalcorepolicychange. Current shared private-file reader uses
O_NONBLOCK+NOFOLLOW+boundedfstat/read to reject an accidentalFIFO without hanging.
New owner4010 FILE-keybridge probe and full namespace tests passed; live online
backup rerun afterfileconfigmigration also succeeded withservice continuouslyclosed.


## Actual activation and rollback entry

The final owner overlay contained 33 changed files (2546 diff lines), rooted in
actual live source, with original package/lock, dependency symlink, content/config
and private env prefix preserved. Fresh owner TypeScript check, exact nginx test,
source/content/config/env/ledger/payload seal and >1.25GiB free-space gate passed.
The reviewed transaction was executed as root:

```
bash /var/lib/cirno11-deploy/20261110-guestbook-072453-dirty/candidate/activate.sh --seal
bash /var/lib/cirno11-deploy/20261110-guestbook-072453-dirty/candidate/activate.sh
systemctl enable cirno11-guestbook.service
systemctl enable --now cirno11-guestbook-backup.timer
```

Activation exited zero and removed its maintenance guard after real signed owner
session/bridge, unauthorized/CSRF/origin refusal, closed public config/no-store,
private-path 404, oversized-body 413, static routes and document CSP checks.
New current: `/var/www/cirno11/releases/20261110-guestbook-072453-dirty`.
Retained old app: `/var/www/cirno11/app-before-20261110-guestbook-072453-dirty`.
Root-private original nginx/env/ledger/current metadata:
`/var/lib/cirno11-deploy/20261110-guestbook-072453-dirty/backup`.
Guestbook was restarted after app rename; actual namespace credential/archive and
private-file role assertions passed again. Final guest PID39580 used 16 tasks and
79,060,992 memory bytes in the observed sample, with unchanged hard controls.
Runtime manifest contains 1089 files; three agent-created trial scripts were
removed from the deployed runtime, retaining isolated fixture data/evidence.

Guest service and daily online-backup timer are enabled and active. First timer
schedule observed: 2026-11-11 03:21:50 CST (randomized daily schedule). Online
backup had already passed actual bounded runs and isolated restore before enable.
Post-cutover public config is enabled=false, owner session endpoint returns200,
and root free space was1,595,162,624bytes. Traffic diagnostics was left unchanged.

Rollback entry (root; performs drift/freeze checks and refuses newer writes):
`bash /var/lib/cirno11-deploy/20261110-guestbook-072453-dirty/candidate/rollback.sh`.
It retains all guestbook DB/WAL/snapshots/keys, preserves new hashed assets for
open tabs, restores old owner/current/nginx/ledger and validates restored public
behavior. It rebuilds then tests the namespace and stops/disables the new guest
service and optional backup timer before reopening. A failure after any reopening
attempt preserves current app/ledger and re-closes the owned maintenance guard;
never remove that guard manually or bypass rollback drift checks.

Transaction SHA256: activate429b5b8020d60fc458cf929f309122c29dd7edf6a548db7303673f98c62fe710,
rollback3c439c98ab439a111891d457223ac08a4c25ae155f56485e4cdfb7d97a82eab4,
patched private maintenance41ae761e983f70ce359abfb51bcad0a79b9ec9bca5949035b4ad3219966a8657.
The historical production maintenance helper was not overwritten.
Evidence: `activation-actual.log`, `post-activation-actual.log`,
`final-seal.log`, `final-owner-check.log`, `namespace-after-activated.json` and
root-private `activation-seal.json` under the recorded evidence locations.

## Independent public browser acceptance

Main-agent Chromium checks against `https://plusplus7.com` passed after guard
release. `scripts/qa-article-outline.mjs` verified viewport-centered text at
1440/1100px, left-edge placement, scroll collapse, edge hover/re-entry, keyboard
heading focus, and the 390px disclosure without horizontal overflow. Both normal
and reduced motion runs passed. Public guestbook desktop/390px screenshots and
HTTP checks confirmed its actual closed config/sitekey, no-store, private404,
anonymous owner401, ordinary session response, disabled submission and zero idle
widget requests. Screenshots and timestamped result are retained in local
`output/deploy/20261110-guestbook-072453-dirty/public-browser/`; outline captures
are under `output/article-outline/`.

These are actual public read-only browser checks, not genuine CAPTCHA submission
or domestic/native-phone/in-app-browser acceptance. Task6.5 remains incomplete;
anonymous submissions remain closed. Final local code checks were43files432tests,
TypeScript clean, strict OpenSpec valid, diff whitespace clean and zero matches
for the real Turnstile secret in candidate tracked/unignored repository files.


## Owner-approved anonymous activation

After deployment, the owner explicitly requested immediate anonymous publication
using the previously provided, already configured Turnstile secret. This authorizes
a controlled activation before task6.5 completes; no Cloudflare secret rotation,
verification bypass or relaxed resource/backup/ingress policy is authorized.
The operator will use the loopback private moderation endpoint with the service
key read into memory from the private JSON, never a CLI argument or environment.
Fresh-token success/replay and real mobile/domestic/in-app-browser samples remain
unverified and6.5 remains unchecked. The same authenticated action with enabled=false
immediately closes new anonymous submissions while preserving existing discussion.
Actual activation and post-change results are appended below after execution.


Controlled activation completed successfully (evidence completed 2026-11-10T17:41:36+08:00): initial current release and both
services healthy, initial public enabled=false; fixed loopback
`POST /internal/guestbook/manage` with `{action:"enabled",enabled:true}` returned200.
Service key was read directly into Node memory from the private JSON, never in
arguments, environment or output. No config-file/Cloudflare secret change, restart,
nginx reload or new release was needed. Public config now enabled=true with
no-store. Two bounded public negative requests returned400 (missing token) and403
(invalid token); read-only SQLite queries confirmed neither exact random test
idempotency key was persisted. No synthetic message was inserted or removed.
Homepage, long article, admin entry and `/api/session` all returned200. Evidence:
`anonymous-activation-actual.log`; script `enable-anonymous.mjs` is retained in the
root-private deployment directory and local ignored evidence. This supersedes the
earlier closed-state snapshots above; those remain historical evidence.

Immediate re-close: use the authenticated owner control to disable submissions, or
root execute the prepared, syntax-checked private helper (not executed during this
activation):

```
/var/www/cirno11/node-v22.12.0-linux-x64/bin/node /var/lib/cirno11-deploy/20261110-guestbook-072453-dirty/disable-anonymous.mjs
```

This sends only the fixed enabled=false moderation action and verifies the public
closed flag, preserving existing discussion. Verification/network failure still
rejects publication. Real fresh-token success and replay, mobile/domestic network
and in-app-browser acceptance remain outstanding; owner approval does not prove
those experiences. Existing root-only historical Cloudflare secret retention is
unchanged and not described as rotation.
