## ADDED Requirements

### Requirement: Azure photo SAS safety
The system MUST accept an Azure-hosted photography original only when its source is an HTTPS Azure Blob URL with a blob-scoped, read-only, HTTPS-only SAS, a non-empty signature, and a future expiry. The system MUST NOT include the complete SAS URL or signature in application errors or publish logs.

#### Scenario: Owner submits a safe Azure Blob SAS
- **WHEN** the owner submits a standard Azure Blob URL with `sr=b`, `sp=r`, `spr=https`, a signature, and a future expiry
- **THEN** the system accepts the URL as an Azure photography source and preserves the signed URL for public original-image rendering

#### Scenario: Owner submits an unsafe Azure Blob SAS
- **WHEN** the owner submits an expired token, an account- or container-scoped token, a non-HTTPS URL, or a token with permissions beyond blob read
- **THEN** the system rejects the photography source with field-level validation feedback and does not save the photo metadata

#### Scenario: Azure source processing fails
- **WHEN** validation, remote reading, or thumbnail generation for an Azure photo fails
- **THEN** the system reports a stable error code and redacted blob context without logging the signature or complete query string

## MODIFIED Requirements

### Requirement: Photography CRUD
The system SHALL allow the owner to create, read, update, and delete photography entries using either a multipart image upload or a validated Azure Blob SAS original. Multipart photo upload SHALL preserve the local original file, generate a separate compressed thumbnail, and record both media references. An Azure-backed entry SHALL preserve the remote original URL, store only a derived local thumbnail, and retain a stable photo identity when its SAS is rotated.

#### Scenario: Owner uploads photo
- **WHEN** the owner creates a photography entry with an image file, shooting date, and location
- **THEN** the system accepts the image as a multipart file upload, stores the original image file, generates a separate compressed thumbnail file, and records the metadata

#### Scenario: Owner adds Azure-hosted photo
- **WHEN** the owner creates a photography entry with a valid Azure Blob SAS URL, shooting date, and location
- **THEN** the system reads the Azure original, stores an 800px WebP thumbnail without storing the original on the VPS, and records the Azure original and local thumbnail references

#### Scenario: Owner rotates SAS for the same blob
- **WHEN** the owner replaces only the SAS query for an existing Azure-backed photo and its local thumbnail exists
- **THEN** the system preserves the photo ID and unrelated metadata, saves the new signed URL, and reuses the existing thumbnail

#### Scenario: Owner replaces the Azure source blob
- **WHEN** the owner changes the Azure account, container, or blob pathname for an existing photo
- **THEN** the system preserves the photo ID and regenerates its local thumbnail from the replacement original before saving the source change

#### Scenario: Owner updates photo metadata
- **WHEN** the owner edits a photography entry
- **THEN** the system updates the stored metadata

#### Scenario: Owner deletes photo entry
- **WHEN** the owner deletes a photography entry
- **THEN** the system removes or disables the metadata entry from the public gallery

#### Scenario: Owner uploads a large photo
- **WHEN** the owner uploads a photo larger than 20MB within the configured upload size limit
- **THEN** the system accepts the multipart upload without failing because of base64 JSON body expansion

### Requirement: Photo and lab management presentation
The admin UI SHALL make local photo upload, Azure photo reference management, photo metadata management, and lab metadata management easier to distinguish from the blog editor. Photo and lab metadata SHALL be manageable through structured list controls for routine add, edit, rotation, and delete operations instead of requiring raw JSON editing. The profile-content JSON editor SHALL provide parsing validation, formatting controls, and a save action; these controls SHALL NOT replace structured photo or lab management.

#### Scenario: Owner manages photos
- **WHEN** the owner views the photo manager
- **THEN** the system displays a choice between local upload and Azure SAS source fields together with a structured photo list containing thumbnails, titles, source status, and delete controls

#### Scenario: Owner views Azure photo status
- **WHEN** an Azure-backed photo appears in the structured photo list
- **THEN** the system identifies it as Azure-hosted, displays its SAS expiry without displaying the signature, and warns when expiry is within 30 days

#### Scenario: Owner edits Azure photo source
- **WHEN** the owner chooses to update an existing Azure-backed photo
- **THEN** the system provides a structured control to replace or rotate the SAS URL without requiring the photo to be deleted and recreated

#### Scenario: Owner deletes photo metadata
- **WHEN** the owner deletes a photo from the structured photo list
- **THEN** the system removes the photo entry from stored photo metadata

#### Scenario: Owner manages lab metadata
- **WHEN** the owner views lab management
- **THEN** the system displays a structured lab item list with item details, edit controls, delete controls, and enough context to distinguish it from photo metadata editing

#### Scenario: Owner adds lab metadata
- **WHEN** the owner submits the lab item form with valid fields for an external, internal, or Markdown page item
- **THEN** the system adds a valid lab metadata item to the structured lab list and persists it

#### Scenario: Owner previews Markdown lab page content
- **WHEN** the owner enters Markdown body content for a lab page item
- **THEN** the system displays a rendered preview without publishing the content

#### Scenario: Owner edits valid JSON metadata
- **WHEN** the owner edits profile content in its JSON editor and the JSON is valid
- **THEN** the system allows the owner to format and save the metadata

#### Scenario: Owner edits invalid JSON metadata
- **WHEN** the owner edits profile content in its JSON editor and the JSON is invalid
- **THEN** the system displays validation feedback and prevents saving the malformed metadata

#### Scenario: Owner edits lab metadata
- **WHEN** the owner selects an existing external, internal, or Markdown page item from the structured lab list and saves valid changes
- **THEN** the system updates that item without replacing unrelated lab entries
