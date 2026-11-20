# Implementation evidence — 2026-11-18

## Publishing result

- Production observation and real local filesystem reproduction: [diagnosis](../../../../resources/PUBLISH_DIAGNOSIS_2026-11-18.md). The latest verified release was activated before retention failed with EACCES. No historical job is rewritten.
- Two new regressions in `tests/publish.test.ts` first failed against the original implementation: success became failed after a deletion error, and success was not persisted before held cleanup. Evidence: `output/deploy/publish-failures-20261118/retention-tests-red.log` (2 failed, 12 passed).
- The minimal PublishService change persists activation first, catches deletion errors individually, removes only deleted release records, and guards the entire running lifecycle against publication/rollback overlap. Current/protected releases remain protected.
- Targeted verification: 14/14 tests passed (`retention-tests-green.log`). Full verification: 59 test files, 504 tests passed (`all-tests.log`); TypeScript and repository formatting checks passed (`typecheck.log`, `format.log`). Runtime: local pinned Node 22.12.0.
- Independent product-code review found no blockers and independently ran all 14 publish tests. Reviewed source SHA256: `4499cd6f75286dc812d3534113c24d7e3bad7e7a78f72ce04fda`.

## Operator delivery

- [Operator scope, guards, backups and recovery](../../../../resources/PUBLISH_REPAIR_2026-11-18.md).
- Independent review identified three concrete issues: the reviewed source digest was not pinned in the script, post-apply static metadata accepted a fresh baseline, and failed rollback lost its retry path. All were corrected before final delivery, with regressions covering real bundle validation, injected static-byte drift and rollback failure followed by retry.
- Root and reviewer independently ran all 19 isolated operator fixture tests successfully; Python syntax and Python 3.6 grammar validation passed. Ownership/service operations were mocked; these tests do not constitute a production apply.
- Independent approval and root hash verification bind the final script to SHA256 `183c762943487c30ed2bb1d9215134ed39adbb90cbf7c0d07bd549cec3aa6e5d`.
- Final four-file bundle staged at `/home/admin/cirno11-publish-repair-20261118/` (admin/0700; files0600). Production Python3.6.8 default read-only check passed at `2026-11-18T06:12:28Z`. Remote hashes match local reviewed files; manifest SHA256 `d4cfe3aec79d9a9ffff4e07044fa48a253559eaec8b01d2a2e367b99f8648e26`. Evidence: `output/deploy/20261118-publish-retention-repair/final-remote-check.json`.
- At pre-apply delivery, live source was the original SHA256 `1fb8c05b380190682d2de7f44e155249f88b3426c02f64c30b979581b67b5401`; current was `20261118-054703` and historical job was failed. The agent did not execute production apply/restart/chown. Owner command: `sudo python3 /home/admin/cirno11-publish-repair-20261118/repair.py apply`.
- Strict OpenSpec validation and diff whitespace checks passed at delivery.

## Owner execution

- Owner subsequently reported `apply-complete`, `apiHealthy: true`, unchanged current `/var/www/cirno11/releases/20261118-054703`, unchanged ledger, and backup `/var/lib/cirno11-publish-repair/20261118-publish-retention-repair`.
- Independent read-only production verification passed at `2026-11-18T06:19:46Z`: default script reports `already-applied-check-passed`, live source matches reviewed SHA256, all705 target entries match intended owners and original static bytes/inodes/mtime/modes, current and ledger remain unchanged. API and guestbook are active; 11 public HTTP checks returned200, including the latest article and API session. Public data remains37articles/12photos/11EXIF. Evidence: `output/deploy/20261118-publish-retention-repair/post-apply-check.json`.
- The next real owner publish remains pending; no publishing action was triggered by verification. Historical failed status is intentionally preserved and does not indicate a failed repair.

## 2026-11-19 archive readiness check

- The read-only production ledger still shows the last owner publish as the pre-repair job `20261118-054703`. Nine later releases were activated manually. The current release remains `20261119-catalog-write-guard-7d914de-dirty`. With 16 retained entries and the configured retention of 5, one successful owner publish would nominate 12 older releases for cleanup. This audit did not trigger publication.

## 2026-11-20 owner publish acceptance

- With explicit owner approval, sent one authenticated `POST /api/publish`. Job `20261120-063126` activated the verified release and persisted `succeeded` with 18 records before cleanup. The final persisted ledger kept five records. All 13 preflight nominees were removed, no cleanup warning was emitted, and 31 untracked directories were preserved.
- The active pointer and authenticated release list agreed. The prior active release `20261120-reading-focus-7d914de-dirty` passed release verification and remains available for rollback. Actual article documents, missing-article 404, corrected date, static assets and service health passed public checks. [Verification and rollback](../../../../resources/DEPLOY_2026-11-20_OWNER_PUBLISH.md)
