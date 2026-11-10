## MODIFIED Requirements

### Requirement: Photography metadata storage
The system SHALL store photography metadata in a structured JSON document in the GitHub content repository, including references to each photo's preserved original and generated thumbnail when available. An Azure-backed photography entry SHALL persist the exact Azure Blob SAS original URL and a deterministic local WebP thumbnail reference without storing the original image binary in GitHub or on the VPS.

#### Scenario: Photo metadata is committed
- **WHEN** the owner creates or updates a photography entry
- **THEN** the system commits the updated photography metadata document to GitHub

#### Scenario: Azure photo metadata is committed
- **WHEN** the owner saves a validated Azure-backed photography entry
- **THEN** the committed metadata preserves the exact signed original URL together with the local thumbnail URL and the entry's existing public metadata

#### Scenario: Azure SAS is rotated
- **WHEN** the owner rotates the SAS query for an unchanged Azure blob
- **THEN** the system commits the replacement signed URL while preserving the photo ID and local thumbnail reference

#### Scenario: Photo metadata includes original and thumbnail references
- **WHEN** the owner uploads a new photography entry
- **THEN** the committed metadata contains a reference to the preserved original image and a reference to the generated thumbnail image

### Requirement: Local media references
The system SHALL allow GitHub metadata to reference image files stored outside GitHub, including preserved local originals, Azure Blob SAS originals, and generated local thumbnails.

#### Scenario: Photo metadata references local image
- **WHEN** a photography entry is read from GitHub metadata
- **THEN** the system can resolve the associated local original image or public media URL for rendering

#### Scenario: Photo metadata references Azure original
- **WHEN** an Azure-backed photography entry is read from GitHub metadata
- **THEN** the system preserves the complete signed Azure original URL for focused public rendering

#### Scenario: Azure photo metadata references local thumbnail
- **WHEN** an Azure-backed photography entry is read from GitHub metadata
- **THEN** the system resolves its deterministic local WebP URL for gallery and homepage rendering

#### Scenario: Photo metadata references local thumbnail
- **WHEN** a photography entry with a thumbnail reference is read from GitHub metadata
- **THEN** the system can resolve the associated local thumbnail image or public media URL for gallery list rendering
