# editorial-home Specification

## Purpose
Help visitors discover writing and other published work through a homepage generated from the public archive.

## Requirements

### Requirement: Generated editorial home model
The system SHALL generate a deterministic home model from published public content without including article bodies, drafts, disabled Lab entries, or admin-only fields.

#### Scenario: Public data generation runs
- **WHEN** the content generator processes valid public content with an injected date basis
- **THEN** it emits recent writing, rediscovery, photography, Lab, count, and latest-update data with stable ordering and public references

#### Scenario: Draft resembles an eligible home entry
- **WHEN** an unpublished post is newer or otherwise matches a home selection rule
- **THEN** the draft and all of its metadata are absent from the generated home model

### Requirement: Recent writing module
The home page SHALL feature a bounded set of recent published posts with enough context to decide what to read.

#### Scenario: Visitor views recent writing
- **WHEN** published posts exist
- **THEN** the home page shows recent titles, dates, summaries or excerpts, tags, and links in deterministic reverse-chronological order

#### Scenario: No published writing exists
- **WHEN** there are no published posts
- **THEN** the recent-writing area displays an intentional empty state and no broken article link

### Requirement: Archive rediscovery
The home page SHALL surface one deterministic older published article and SHALL explain its archival context.

#### Scenario: A date-related older post exists
- **WHEN** a published post shares the configured build month and day and is not already the primary recent item
- **THEN** the rediscovery module selects the deterministic eligible match and links to it

#### Scenario: No date-related post exists
- **WHEN** no eligible published post shares the configured month and day
- **THEN** the rediscovery module selects the oldest published post using stable tie-breaking

### Requirement: Cross-section highlights
The home page SHALL provide bounded photography and enabled Lab highlights that lead to their public destinations.

#### Scenario: Photography and Lab content exists
- **WHEN** generated public photos and enabled Lab entries are available
- **THEN** the home page shows representative images, labels, context, and valid links for each available section

#### Scenario: A highlighted section is empty
- **WHEN** photography or enabled Lab content is unavailable
- **THEN** that module displays a polished section-specific empty state without fetching admin data

### Requirement: Archive statistics
The home page SHALL present generated public archive counts and latest-update context using labels understandable without relying on color or icons alone.

#### Scenario: Visitor reviews archive identity
- **WHEN** the visitor opens the home page
- **THEN** the page displays accurate published-post, public-photo, enabled-Lab, and tag statistics available from the generated model
