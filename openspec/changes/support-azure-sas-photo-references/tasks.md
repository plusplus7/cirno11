## 1. Azure Reference Contract

- [x] 1.1 Add a shared Azure Blob SAS parser that preserves the submitted URL string while exposing redacted blob identity, expiry, permissions, and a query-independent source key.
- [x] 1.2 Enforce standard HTTPS Azure Blob hosts, non-empty blob paths, `sr=b`, `sp=r`, `spr=https`, a signature, and future expiry while rejecting broader scopes, permissions, credentials, fragments, and incompatible IP restrictions.
- [x] 1.3 Integrate Azure-source validation into `PhotoEntry` validation without changing the accepted shape or behavior of existing local `/media/...` photo records.
- [x] 1.4 Add unit tests with fake signatures for valid, expired, malformed, over-permissioned, account/container-scoped, and redacted-error cases.

## 2. Thumbnail-Only Media Pipeline

- [x] 2.1 Extract the existing 800px auto-rotated WebP transformation so local uploads and Azure-backed photos use the same bounded thumbnail settings.
- [x] 2.2 Extend the media storage contract with deterministic thumbnail path resolution, existence checks, and thumbnail-only atomic writes that do not persist an Azure original.
- [x] 2.3 Implement Azure image reading with redirect rejection, timeout handling, image content checks, a streamed 100MB limit, and Sharp input/pixel safeguards.
- [x] 2.4 Implement Azure thumbnail preparation so a same-blob SAS rotation reuses an existing thumbnail while a changed blob or missing WebP regenerates it.
- [x] 2.5 Add media-service tests proving atomic replacement, interrupted-write safety, byte-limit enforcement, no original persistence, reuse for query-only rotation, and regeneration for a changed source.

## 3. Owner API and Metadata Persistence

- [x] 3.1 Add an authenticated, CSRF-protected owner operation that prepares a new or existing Azure photo reference and returns its stable ID, exact original URL, deterministic thumbnail URL, and expiry.
- [x] 3.2 Connect the preparation operation to the existing photo metadata save flow while preserving title, date, location, tags, publication state, and ID during SAS rotation.
- [x] 3.3 Map validation, download, and image-processing failures to stable API errors whose messages and fields never include `sig` or the complete query string.
- [x] 3.4 Add API and content-store tests for authorization, safe reference creation, same-blob rotation, source replacement, failure cleanup, exact URL round-tripping, and unchanged multipart upload behavior.

## 4. Admin Photography Workflow

- [x] 4.1 Add local-upload and Azure-SAS source modes to the structured photo form while keeping title, date, location, and publication metadata common to both modes.
- [x] 4.2 Add Azure URL preview and field-level validation feedback that does not echo the signature after submission fails.
- [x] 4.3 Show Azure source identity and expiry in the photo list, warn within 30 days of expiry, and provide an edit/rotate action for existing Azure-backed photos.
- [x] 4.4 Keep photo state and controls stable across successful rotation, failed preparation, source replacement, deletion, and local upload interactions.

## 5. Publish-Time Thumbnail Recovery

- [x] 5.1 Add a shared `ensure` operation that validates each published Azure reference and checks its deterministic thumbnail under `LOCAL_MEDIA_ROOT`.
- [x] 5.2 Integrate thumbnail assurance before `generate-public-data.ts` serializes published photos, using bounded concurrency and skipping Azure downloads when the WebP already exists.
- [x] 5.3 Regenerate a missing WebP atomically from the Azure original and fail the build with redacted photo context when expiry, download, validation, or conversion prevents recovery.
- [x] 5.4 Add build and publish-service tests proving existing thumbnails are reused, deleted thumbnails are recovered, remote originals are never persisted, and a recovery failure leaves the active release unchanged.

## 6. Public Gallery Resilience

- [x] 6.1 Update homepage and photography-card image handling to fall back once from a failed local thumbnail to the Azure original without calling a write API.
- [x] 6.2 Add a stable unavailable-image state and prevent retry loops when both thumbnail and original fail.
- [x] 6.3 Verify that the focused photo view continues loading the Azure original directly while local-uploaded photos retain their existing behavior.
- [x] 6.4 Add focused public-client tests for thumbnail success, single original fallback, double failure, and direct original modal rendering.

## 7. Documentation and Verification

- [x] 7.1 Update product, engineering, QA, and deployment notes with Azure-original exposure, accepted SAS constraints, outbound Azure access, writable thumbnail storage, rotation, and self-healing checks.
- [x] 7.2 Run `npm run check`, `npm test`, and `npm run build:static`, and record the results in the change delivery evidence.
- [ ] 7.3 Manually add an Azure-backed photo and verify that only its WebP is stored locally, gallery/home use the WebP, and the focused view requests the Azure original.
- [ ] 7.4 Manually rotate a same-blob SAS, replace the source blob, remove a thumbnail and republish, then verify reuse, regeneration, redacted failures, and active-release preservation.
