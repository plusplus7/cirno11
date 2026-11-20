## MODIFIED Requirements

### Requirement: Build-time public generation
The system SHALL generate public blog, photography, and lab pages at build time from the content store. Before generating public data, the build SHALL ensure every published Azure-backed photo has a valid, unexpired original reference and an available deterministic local WebP thumbnail.

#### Scenario: Public build runs
- **WHEN** a public site build runs
- **THEN** the generated output includes public pages for published blog posts, photography entries, and lab entries

#### Scenario: Azure photo thumbnail already exists
- **WHEN** static generation checks a published Azure-backed photo whose expected local WebP exists and whose source blob is unchanged
- **THEN** thumbnail preparation reuses the WebP without downloading or storing the Azure original for that step

#### Scenario: Azure photo thumbnail is missing
- **WHEN** static generation checks a published Azure-backed photo whose expected local WebP does not exist
- **THEN** the build reads the Azure original, atomically writes a regenerated WebP thumbnail, and continues only after the thumbnail is complete

#### Scenario: Azure photo thumbnail cannot be recovered
- **WHEN** the SAS is expired or invalid, the Azure original cannot be read within the configured safety limits, or thumbnail generation fails
- **THEN** the public build fails before a new release is activated and identifies the affected photo using redacted source context
