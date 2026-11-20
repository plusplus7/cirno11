## ADDED Requirements

### Requirement: Pre-rendered published article document
Each generated published-article route document SHALL contain semantic metadata and the sanitized article body before client JavaScript executes.

#### Scenario: Static article route is inspected
- **WHEN** verification reads a generated route document for a published post
- **THEN** the document contains the post title, public metadata, stable heading IDs, sanitized body content, and a progressive-enhancement marker

#### Scenario: Article contains unsafe source markup
- **WHEN** source Markdown contains markup excluded by the approved sanitizer
- **THEN** neither the static route document nor the partitioned article payload contains the excluded markup

#### Scenario: Draft route is inspected
- **WHEN** verification searches generated route documents and assets for an unpublished post
- **THEN** no route document, fallback body, manifest entry, search entry, home entry, or article payload exposes the draft

### Requirement: Static article enhancement handoff
The client SHALL preserve the pre-rendered article until interactive content is ready and SHALL replace it atomically without leaving duplicate readable content.

#### Scenario: Article payload loads successfully
- **WHEN** the interactive article has rendered from the matching partitioned payload
- **THEN** the pre-rendered container is removed and exactly one readable article remains

#### Scenario: Article payload fails to load
- **WHEN** the partitioned payload is missing or unreadable
- **THEN** the pre-rendered article remains visible and the visitor receives recovery navigation

### Requirement: Public bundle boundary verification
Release verification SHALL confirm that owner-only workspace modules are emitted asynchronously and are absent from the initial public dependency graph.

#### Scenario: Clean production build completes
- **WHEN** verification analyzes the emitted entrypoints and chunks
- **THEN** public initial assets exclude owner editor and release-management modules while the admin route remains loadable

### Requirement: Responsive image output verification
Release verification SHALL validate designated responsive image derivatives, intrinsic metadata, references, and performance budgets before activation.

#### Scenario: Responsive derivatives are generated
- **WHEN** a production build processes a designated source image
- **THEN** expected versioned widths and formats exist, generated markup references existing files, and dimensions match the metadata

#### Scenario: Image or bundle budget regresses
- **WHEN** a required derivative is missing, a reference is broken, or an accepted public transfer budget is exceeded
- **THEN** verification fails and the active immutable release remains unchanged

## MODIFIED Requirements

### Requirement: Build-time public generation
The system SHALL generate public blog, photography, Lab, editorial-home data, responsive presentation imagery, and static published-article documents at build time from the validated content store.
Before generating public data, the build SHALL ensure every published Azure-backed photo has a valid, unexpired original reference and an available deterministic local WebP thumbnail.

#### Scenario: Public build runs
- **WHEN** a public site build runs
- **THEN** the generated output includes public pages for published blog posts, photography entries, and Lab entries; a deterministic editorial-home model; responsive designated imagery; and semantic article route documents containing sanitized published bodies

#### Scenario: Azure photo thumbnail already exists
- **WHEN** static generation checks a published Azure-backed photo whose expected local WebP exists and whose source blob is unchanged
- **THEN** thumbnail preparation reuses the WebP without downloading or storing the Azure original for that step

#### Scenario: Azure photo thumbnail is missing
- **WHEN** static generation checks a published Azure-backed photo whose expected local WebP does not exist
- **THEN** the build reads the Azure original, atomically writes a regenerated WebP thumbnail, and continues only after the thumbnail is complete

#### Scenario: Azure photo thumbnail cannot be recovered
- **WHEN** the SAS is expired or invalid, the Azure original cannot be read within the configured safety limits, or thumbnail generation fails
- **THEN** the public build fails before a new release is activated and identifies the affected photo using redacted source context

#### Scenario: Generated contracts are invalid
- **WHEN** headings, reading statistics, home selections, responsive image references, or article route content fail validation
- **THEN** the build fails before an immutable release is activated
