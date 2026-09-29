## MODIFIED Requirements

### Requirement: Photography metadata storage
The system SHALL store photography metadata in a structured JSON document in the GitHub content repository. An Azure-backed photography entry SHALL persist the exact Azure Blob SAS original URL and a deterministic local WebP thumbnail reference without storing the original image binary in GitHub or on the VPS.

#### Scenario: Photo metadata is committed
- **WHEN** the owner creates or updates a photography entry
- **THEN** the system commits the updated photography metadata document to GitHub

#### Scenario: Azure photo metadata is committed
- **WHEN** the owner saves a validated Azure-backed photography entry
- **THEN** the committed metadata preserves the exact signed original URL together with the local thumbnail URL and the entry's existing public metadata

#### Scenario: Azure SAS is rotated
- **WHEN** the owner rotates the SAS query for an unchanged Azure blob
- **THEN** the system commits the replacement signed URL while preserving the photo ID and local thumbnail reference

### Requirement: Local media references
The system SHALL allow GitHub metadata to reference image files stored outside GitHub, including local media URLs, Azure Blob SAS originals, and locally derived thumbnails.

#### Scenario: Photo metadata references local image
- **WHEN** a locally uploaded photography entry is read from GitHub metadata
- **THEN** the system can resolve the associated local image or public media URL for rendering

#### Scenario: Photo metadata references Azure original
- **WHEN** an Azure-backed photography entry is read from GitHub metadata
- **THEN** the system preserves the complete signed Azure original URL for focused public rendering

#### Scenario: Azure photo metadata references local thumbnail
- **WHEN** an Azure-backed photography entry is read from GitHub metadata
- **THEN** the system resolves its deterministic local WebP URL for gallery and homepage rendering
