# 2026-11-12 Refactor deployment attempt

Owner explicitly requested deploying the current dirty worktree after being informed of failed loading-time acceptance. This is not a completed deployment or performance acceptance.

SRE confirmed SSH access, Node22.23.4, API active, no pending publish, about1.65GB free, current=/var/www/cirno11/releases/20261110-160143. Created isolated /var/www/cirno11/staging/20261112-client-refactor-dirty/app-candidate, preserving production content/config/private environment/dependencies. Uploaded and verified overlay archive, extracted candidate and removed obsolete src/client/AdminApp.tsx. No secrets printed.

Candidate npm run check reached tsc --noEmit; the SSH command timed out and its exit state is unknown. Subsequent short SSH probes repeatedly failed during banner exchange. No static build, probe service, active symlink switch or service restart was performed. Last confirmed current remains20261110-160143; its current health cannot be asserted after connectivity loss. A fresh public homepage request from this workstation also timed out after20s.

Before resuming: restore access, inspect memory/processes and the pending TypeScript check, verify current/API health and candidate integrity, then build, prepare backup/rollback, probe and activate sequentially. Never start duplicate heavy checks blindly. Local overlay evidence remains output/deploy/20261112-client-refactor-dirty/.

## Recovery attempt

A subsequent owner request was interpreted as retrying recovery. Independent HTTPS homepage and /api/session probes again failed during TLS handshake after8s (HTTP000). SRE's admin SSH probe again timed out during banner exchange. No candidate activation, process termination or service restart was performed. Server resource/process state and the outage cause remain unverified; do not attribute the outage to TypeScript without evidence. Recovery requires restored SSH access or an existing authorized cloud-console/VNC session to inspect resources/processes and service health.

After the owner reboot, access recovered and deployment subsequently completed. See [successful deployment](DEPLOY_2026-11-12_REFACTOR.md) for the active release, verification and rollback.
