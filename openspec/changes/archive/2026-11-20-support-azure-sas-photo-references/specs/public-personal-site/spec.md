## MODIFIED Requirements

### Requirement: Public photography gallery
The public gallery SHALL use photo metadata and local or Azure media references. Gallery and homepage lists SHALL prefer local thumbnails and fall back to originals. Visitors SHALL be able to open the original in a viewport-sized modal and close it within the gallery. The modal SHALL load Azure originals directly from their saved SAS URLs.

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

#### Scenario: Visitor opens original photo
- **WHEN** a visitor selects a photo from the photography gallery
- **THEN** the system opens a modal displaying the original image constrained to the current browser viewport

#### Scenario: Visitor closes original photo
- **WHEN** a visitor closes the open photo modal
- **THEN** the system returns the visitor to the photography gallery without navigating away from the page

#### Scenario: Visitor views legacy photo without thumbnail
- **WHEN** a visitor opens the photography page and a photo entry has no thumbnail reference
- **THEN** the system still displays the photo entry using the original image as a fallback
