## MODIFIED Requirements

### Requirement: Public photography gallery
The system SHALL provide a public photography gallery generated from photo metadata and local or Azure media references. Gallery and homepage lists SHALL prefer local thumbnail images, while a focused Azure-backed photo SHALL load its original directly from the persisted Azure Blob SAS URL.

#### Scenario: Visitor opens photography page
- **WHEN** a visitor opens the photography page
- **THEN** the system displays photography entries with thumbnail image, title, shooting date, and shooting location

#### Scenario: Visitor opens Azure-hosted original
- **WHEN** a visitor selects an Azure-backed photo from the gallery
- **THEN** the system opens the focused view using the Azure Blob SAS original without proxying or persisting the original on the VPS

#### Scenario: Azure photo thumbnail is missing after publication
- **WHEN** a visitor's request for an Azure-backed photo's local thumbnail fails
- **THEN** the public client attempts the Azure original once as a visual fallback without requesting server-side thumbnail generation

#### Scenario: Photo has no usable thumbnail or original
- **WHEN** both the thumbnail and its original image fail to load
- **THEN** the public client stops retrying and presents a stable unavailable-image state without a request loop
