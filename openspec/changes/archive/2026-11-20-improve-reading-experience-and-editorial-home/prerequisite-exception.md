# Prerequisite Exception

At the start of this preview, `improve-blog-discovery-admin-and-publishing` was at 48/50 with two carried acceptance items.

- Prior task 1.5 (correct the malformed 2021 source-post date) is assigned to this change's task 1.3 baseline audit. The generated output MUST continue to reject or normalize invalid dates, and the source correction must be recorded before final delivery when the configured content source is writable.
- Prior task 8.3 (desktop/mobile browser QA) is superseded by this change's broader tasks 8.3 and 8.4. Those checks include all earlier search, archive, routing, metadata, admin, session, publish-log, and rollback coverage in addition to the new reading and home behavior.

The prerequisite's manifest v2, split article payload, discovery, validation, security, publish, rollback, and draft-exclusion contracts are accepted as the implementation baseline. This exception authorizes development on top of that baseline but does not authorize production deployment or archival of either change before the carried checks pass.

On November 20, the source correction and the final production route verification closed both carried items. [Discovery acceptance](../2026-11-20-improve-blog-discovery-admin-and-publishing/preview-evidence.md)
