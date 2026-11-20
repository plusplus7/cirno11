## Why

Original photography uploads consume limited VPS storage even when the source images already live in Azure Blob Storage. The owner needs to keep Azure as the long-term original-image host while retaining small, resilient gallery thumbnails on the VPS.

## What Changes

- Add an Azure Blob SAS URL source option to the structured admin photography workflow alongside the existing multipart file upload.
- Keep the full-size original as a long-term Azure HTTPS reference while generating and storing only an 800px WebP thumbnail in local media storage.
- Validate Azure photo references as blob-scoped, read-only, HTTPS-only SAS URLs with a valid signature and future expiry, and avoid exposing complete signatures in logs or errors.
- Allow the owner to replace or rotate the SAS URL for an existing photo without changing its identity or metadata.
- Reuse an existing thumbnail when the Azure blob path is unchanged, and regenerate it when the source blob changes or the local WebP is missing.
- Check published remote-photo thumbnails during static generation, recreate missing thumbnails atomically from Azure, and stop publication before release activation if required media cannot be recovered.
- Let the public gallery fall back to the Azure original when a thumbnail request fails without allowing anonymous requests to write media files.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-content-management`: Photography management accepts and validates Azure Blob SAS references, generates local thumbnails, and supports safe SAS rotation.
- `github-content-store`: Photography metadata can persist an Azure-hosted original reference together with a local derived-thumbnail reference.
- `public-personal-site`: Photography cards use local thumbnails while the focused view loads the Azure original and can recover visually from a missing thumbnail.
- `static-publish-deploy`: Static publication verifies and repairs required remote-photo thumbnails before activating a release.

## Impact

- Affects `PhotoEntry` validation, the admin photo form and client API, admin photo routes/services, `MediaStorage`, public photo rendering, public-data generation, and release verification tests.
- Adds an outbound Azure image read during photo creation, source replacement, or thumbnail recovery, with host allowlisting, redirect rejection, timeouts, response-size limits, image decoding, and atomic thumbnail writes.
- Does not require the Azure SDK or persist Azure originals on the VPS.
- Azure SAS URLs remain visible in GitHub photography metadata and generated public site data because public browsers load the originals directly; accepted tokens must therefore grant only public read-like access to one blob.
