# Implementation Evidence

## Automated verification

- `npm run check`: passed.
- `npm test`: 12 files and 73 tests passed.
- `npm run build:static`: passed.
- `verifyRelease('./dist')` through `node --import tsx`: passed.
- The final static build ran with `NODE_TLS_REJECT_UNAUTHORIZED` removed so Azure and content-source HTTPS use normal certificate verification. The inherited shell initially set it to `0`; no repository environment file sets that key.

## Azure photo coverage

- Shared validation covers valid, expired, malformed, over-permissioned, account/container-scoped, IP-restricted, and redacted-error SAS cases while preserving the exact accepted URL.
- Media tests cover thumbnail-only persistence, atomic replacement safety, streamed byte limits, same-blob query rotation reuse, changed-blob regeneration, publish-time reuse, and missing-thumbnail recovery.
- Owner API tests cover exact URL round-tripping, stable IDs during rotation, source replacement, and redacted failures behind the existing authenticated/CSRF mutation boundary.
- Publish tests cover failed recovery without changing the active release. Public-client tests cover thumbnail success, one original fallback, a stable double-failure state, and direct original use in the focused view.

## Deferred live checks

- No compliant live blob-scoped, read-only Azure SAS was supplied for manual browser verification. The existing account-scoped storage reference in workspace content is intentionally rejected and was not reused.
- Tasks 7.3 and 7.4 remain unchecked until a disposable `sr=b`, `sp=r`, `spr=https` image SAS is available to verify real Azure requests, on-disk WebP-only persistence, same-blob rotation, source replacement, missing-thumbnail publish recovery, and focused-view network behavior.
- No SSH proxy tunnel was used.
