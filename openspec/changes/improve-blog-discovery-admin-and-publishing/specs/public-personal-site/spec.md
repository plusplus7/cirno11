## ADDED Requirements

### Requirement: Explicit public not-found experience
The public site SHALL distinguish unsupported routes from the homepage and SHALL provide a not-found document and recovery navigation.

#### Scenario: Visitor opens an unknown route
- **WHEN** a visitor requests a route that is not a public page or published article
- **THEN** the system displays a not-found state and does not represent the response as the homepage

### Requirement: Per-route article loading state
The public article route SHALL display deliberate loading and failure states while fetching its partitioned payload.

#### Scenario: Article payload cannot be loaded
- **WHEN** a published-looking article route has a missing or unreadable payload
- **THEN** the system displays a recoverable error without exposing draft or admin content

## MODIFIED Requirements

### Requirement: Public blog tag filtering
The system SHALL allow visitors to filter public blog posts by tag and SHALL represent the active tag in a shareable URL.

#### Scenario: Visitor selects a tag
- **WHEN** a visitor selects a tag on the blog page
- **THEN** the system displays only published posts containing that tag and updates the browser URL

#### Scenario: Visitor opens a tag URL
- **WHEN** a visitor opens a supported tag-filter URL directly
- **THEN** the matching tag is active and only matching published posts are displayed

### Requirement: Public blog detail
The system SHALL provide a public detail page for each published blog post using a separately loaded rendered payload and post metadata.

#### Scenario: Visitor opens a published post
- **WHEN** a visitor opens a published post detail route
- **THEN** the system displays the post title, date, tags, summary when available, rendered Markdown body, and adjacent or related navigation

#### Scenario: Visitor opens an unpublished post route
- **WHEN** a visitor opens a route for an unpublished post
- **THEN** the system MUST not expose the post metadata or content in HTML, generated manifests, search artifacts, or article payloads
