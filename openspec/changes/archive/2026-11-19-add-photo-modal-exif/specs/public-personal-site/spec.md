# Spec Delta

## ADDED Requirements

### Requirement: Optional original-photo EXIF caption
The photography page original-image modal SHALL attempt to display available EXIF camera model, focal length, aperture, exposure time and ISO in that order beneath the title. The caption SHALL use smaller text than the title and retain the existing location and date. Other photo presentations SHALL remain unchanged.

#### Scenario: Original contains all supported fields
- **WHEN** a visitor opens an original with readable valid EXIF for all five fields
- **THEN** the modal displays a caption such as `NIKON Z 6 · 50mm · f/2.8 · 1/250s · ISO 100` beneath the title
- **AND** the original image, location and date remain visible

#### Scenario: Only some fields are available
- **WHEN** the original has missing, blank or invalid supported fields
- **THEN** only valid available fields appear in the defined order, with separators only between displayed fields
- **AND** GPS coordinates, serial numbers and unrelated metadata are not displayed

#### Scenario: Caption wraps on a narrow viewport
- **WHEN** a visitor opens an original on a narrow viewport or at increased text zoom
- **THEN** the smaller caption wraps legibly without horizontal overflow or making the image and close control inaccessible

### Requirement: Published EXIF without visitor extraction
The system SHALL publish optional formatted EXIF text in photo metadata after server-side extraction. The modal SHALL display that text without any EXIF-specific original or API request. Refreshing or reopening a photo SHALL NOT require client extraction. Missing metadata SHALL hide the entire caption and never block image viewing.

#### Scenario: Visitor refreshes or reopens an original
- **WHEN** published EXIF text exists and a visitor opens, closes, reopens or refreshes the photography page
- **THEN** the caption comes directly from published photo data without an EXIF reader or metadata request

#### Scenario: Metadata is unavailable
- **WHEN** extraction failed or no supported fields exist
- **THEN** the EXIF caption is absent and ordinary image loading and closing remain usable

### Requirement: Persistent server EXIF cache
The publishing process SHALL persist successful and empty extraction results outside immutable releases and reuse them across process restarts and repeated publishes. Source-reference changes, local file replacement or explicit owner refresh SHALL trigger new extraction. Temporary failures SHALL NOT permanently suppress later extraction. Cache files and diagnostics SHALL NOT expose signed URL queries or unrelated EXIF tags.

#### Scenario: Repeated publish or restarted build
- **WHEN** the photo source is unchanged and a valid cached result exists
- **THEN** the result is reused without reading the original again, including cached absence of EXIF

#### Scenario: Source changes or owner refreshes
- **WHEN** an original reference changes, a local file is replaced, or the owner explicitly requests refresh
- **THEN** metadata is re-extracted and stored for subsequent publishes

#### Scenario: Source or cache is temporarily unavailable
- **WHEN** reading/parsing fails or cache data is corrupt
- **THEN** metadata does not block publishing and a later publish can retry extraction

### Requirement: Bounded server metadata reads
Server EXIF reads SHALL have finite byte/time limits and concurrency. Remote reads SHALL accept only validated Azure Blob read-only HTTPS SAS sources without redirects. Local reads SHALL remain beneath the configured media root, including real symlink targets. Metadata SHALL be limited to the five display fields and SHALL NOT create a public write/fetch endpoint.

#### Scenario: Remote ignores Range or never finishes
- **WHEN** a metadata response exceeds the byte limit or deadline
- **THEN** the bounded read stops and unavailable metadata is omitted without an unrestricted download

#### Scenario: Source attempts path escape or unsupported remote access
- **WHEN** a source escapes the local media root or is not an accepted Azure reference
- **THEN** extraction is rejected before that source is read
