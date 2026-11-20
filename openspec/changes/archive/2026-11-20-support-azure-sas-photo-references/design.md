## Context

The current photography flow accepts a multipart image upload, writes the original and an 800px WebP thumbnail through `LocalMediaStorage`, and persists both URLs in `PhotoEntry`. Public gallery cards use `thumbnailUrl ?? imageUrl`, while the focused modal uses `imageUrl`. Published photo metadata is generated into public JSON, and nginx serves `/media/` from a media directory outside immutable release directories.

The owner already stores source images in Azure Blob Storage and wants Azure to remain the long-term original host because VPS storage is limited. A SAS URL used by a public browser is an intentionally public bearer reference: it will be present in GitHub photo metadata, generated site data, browser developer tools, and Azure requests. The system therefore cannot keep that token secret from visitors, but it can restrict accepted tokens, avoid accidental disclosure through its own logs, and keep only small derived thumbnails on the VPS.

The change crosses admin UI and API behavior, shared validation, media storage, static generation, public fallback behavior, and release safety. It must preserve existing locally uploaded photos and avoid introducing a public endpoint that can fetch remote URLs and write to disk.

## Goals / Non-Goals

**Goals:**

- Let the owner add a photo whose full-size original is a long-lived Azure Blob SAS URL.
- Store only a deterministic 800px WebP thumbnail for that photo on the VPS.
- Restrict Azure references to HTTPS, blob-scoped, read-only SAS URLs that are not expired.
- Preserve the exact signed URL string while parsing a copy for validation and comparison.
- Support SAS rotation without changing the photo ID or unrelated metadata.
- Reuse a valid existing thumbnail when only the SAS query changes.
- Regenerate a thumbnail when it is missing or the source blob path changes.
- Repair missing published-photo thumbnails during static generation before a release can be activated.
- Prevent complete SAS values from appearing in application errors, publish logs, or test fixtures.
- Keep existing multipart uploads and existing photo metadata backward compatible.

**Non-Goals:**

- Uploading originals or generated thumbnails to Azure.
- Generating or renewing SAS tokens through Azure credentials.
- Keeping a public gallery SAS URL confidential from public visitors.
- Supporting Azure account SAS, container-wide SAS, custom Azure domains, sovereign-cloud endpoints, or non-Azure remote image hosts in the first version.
- Replacing `MediaStorage` with a general object-storage abstraction.
- Adding an anonymous thumbnail-generation or image-proxy endpoint.
- Bulk-migrating existing local originals to Azure.

## Decisions

### Preserve the existing photo metadata shape

An Azure-backed photo will continue to use `PhotoEntry.imageUrl` for the original and `PhotoEntry.thumbnailUrl` for the gallery asset:

- `imageUrl`: the exact Azure Blob SAS URL supplied by the owner.
- `thumbnailUrl`: `/media/photos/thumbnails/<photo-id>.webp`.

The source kind is inferred from a validated absolute Azure Blob URL instead of adding a second metadata discriminator. Existing `/media/...` records remain local-photo records and require no migration.

Alternative considered: replace the URL fields with a tagged `source` union. That would make source handling explicit but would expand the public schema, require migration, and add no information that cannot be derived from the constrained URL.

### Accept only least-privilege blob SAS URLs

Shared validation will parse a copy of the supplied URL and require:

- `https:` and a standard `*.blob.core.windows.net` hostname.
- A non-empty account, container, and blob pathname.
- Blob scope (`sr=b`), read-only permissions (`sp=r`), and HTTPS-only protocol (`spr=https`).
- A non-empty signature (`sig`) and a parseable future expiry (`se`).
- No username, password, or fragment.

Account- and container-scoped tokens and tokens with add, create, write, delete, list, tag, move, execute, ownership, permission, or immutability permissions are rejected. An IP restriction that does not cover public visitors is rejected or reported as a field validation error. The original trimmed string is stored unchanged so URL normalization cannot invalidate the signature.

Alternative considered: accept any HTTPS URL and rely on the browser. That would allow persistent arbitrary tracking URLs, make server-side thumbnail generation an SSRF surface, and permit accidentally publishing destructive Azure permissions.

### Prepare Azure references through an authenticated owner operation

The admin photo form will offer local upload and Azure SAS source modes. Preparing an Azure source is an authenticated, CSRF-protected owner mutation that accepts the SAS URL and an optional existing photo ID. The server validates the URL, checks the existing record when present, and returns the stable ID, original URL, deterministic thumbnail URL, and parsed expiry for display. Photo metadata is then persisted through the existing photo save flow.

For a new blob or a missing thumbnail, the preparation operation downloads and decodes the original and writes only the thumbnail. When the existing record has the same Azure origin and pathname and the deterministic thumbnail exists, the operation validates reachability but reuses the thumbnail. Query-only SAS rotation therefore does not spend image-processing work or VPS space.

Alternative considered: save the URL directly from the browser with no owner API preparation. That avoids one API operation but cannot safely verify the remote image, enforce a response-size limit, or generate the local thumbnail.

### Separate thumbnail-only storage from original upload storage

The media layer will gain thumbnail existence and thumbnail-only write operations rather than calling `storePhoto`, which always persists an original. Azure thumbnail paths remain stable at `photos/thumbnails/<photo-id>.webp` and use the existing 800px, auto-rotated, fit-inside WebP settings.

Thumbnail output is written to a uniquely named sibling temporary file and atomically renamed into place. A failed or interrupted download or Sharp conversion leaves the previous thumbnail intact and does not expose a partial WebP.

Alternative considered: write Azure originals through `storePhoto` and delete them after thumbnail creation. That temporarily consumes scarce space and creates failure windows in which originals can be retained accidentally.

### Bound and sanitize remote image reads

Azure reads use the validated URL directly, reject redirects, enforce a timeout, require an image response, cap streamed bytes at the existing 100MB photo limit even when `Content-Length` is absent, and apply Sharp input/pixel limits before encoding. The host is validated before the request, and redirects cannot escape the Azure allowlist.

Errors use stable codes and redacted context such as the account hostname and blob pathname. The `sig` value and full query string are never included in thrown messages or publish output.

Alternative considered: rely only on `Content-Length`. Chunked responses and incorrect upstream metadata could bypass that limit and exhaust memory.

### Self-heal thumbnails during public-data generation

Before `generate-public-data.ts` serializes published photos, a shared photo-media service will ensure that every published photo has its expected thumbnail:

1. Validate the photo metadata and SAS expiry.
2. Check the deterministic thumbnail path under `LOCAL_MEDIA_ROOT`.
3. Reuse the file without contacting Azure when it exists and the source blob has not changed.
4. If it is missing, download the Azure original and atomically generate the WebP.
5. Fail static generation if a required thumbnail cannot be recovered.

This runs before Rsbuild and before release copying or activation, so `PublishService` retains the previous active release on failure. Recovery work should use bounded concurrency to avoid holding several large originals in memory.

Alternative considered: regenerate on the first public `/media/` 404. nginx currently serves media directly, so that would require a new proxy/fallback route and would let anonymous traffic cause outbound downloads, CPU work, and disk writes.

### Provide a read-only browser fallback

Photo cards continue to request the local thumbnail. If that request fails after publication, the React image swaps to the Azure `imageUrl` once for immediate visual continuity. The browser does not call a repair API, and repeated failures do not create a retry loop. The focused modal always uses the Azure original for Azure-backed photos.

Alternative considered: show only a broken-image placeholder. That avoids an original download but makes a recoverable missing-thumbnail incident visible until the next publish.

### Treat expiry and source changes as owner-visible state

The admin list will display the parsed SAS expiry and warn when it is within 30 days. Expired URLs are rejected during save and static generation. Editing an Azure photo keeps its ID, title, date, location, tags, and publication state unless the owner changes them.

Comparisons ignore the query string:

- Same scheme, host, and blob pathname: treat as SAS rotation and reuse an existing thumbnail.
- Different blob pathname or host: treat as source replacement and regenerate the thumbnail.

## Risks / Trade-offs

- [SAS is public and remains usable until expiry or revocation] → Accept only blob-scoped read-only HTTPS tokens, make the exposure explicit in admin copy, and show expiry/rotation state.
- [A long-lived token can remain in Git history and old releases] → Require least privilege and use Azure-side revocation or key rotation when a token is compromised; never imply that deleting current metadata revokes it.
- [Azure downtime or an expired SAS can block an unrelated publish] → Surface the affected photo ID and redacted blob path, preserve the active release, and let the owner rotate the SAS or unpublish the photo.
- [Remote originals increase Azure bandwidth and gallery latency] → Load local WebP thumbnails in lists and request originals only for the focused view or thumbnail-error fallback.
- [Remote image reads can exhaust memory or CPU] → Stream with a hard byte cap, bound concurrency, enforce timeouts and pixel limits, and reject redirects.
- [A thumbnail can disappear after a successful release because `/media/` is shared mutable state] → Use browser fallback immediately and repair on the next save or publish.
- [Inferring source type from URL limits future providers] → Keep provider-specific parsing isolated so a future tagged source model can be introduced if another provider is required.

## Migration Plan

1. Deploy the application code and validation changes before adding Azure-backed photo records.
2. Verify existing local uploads still render, upload, publish, and retain their current metadata.
3. Add one Azure SAS photo through admin, confirm only its WebP appears under local media, and publish.
4. Remove the test thumbnail, republish, and confirm it is regenerated without persisting the original.
5. Rotate the SAS query for the same blob and confirm the photo ID and thumbnail remain unchanged.

No metadata migration or nginx change is required. Rolling back the application leaves Azure `imageUrl` and local `thumbnailUrl` fields readable by the previous public client; only Azure-specific admin validation and automatic repair become unavailable.

## Open Questions

None. The selected behavior is long-term Azure originals, VPS-local WebP thumbnails, and authenticated/save-time plus publish-time recovery.
