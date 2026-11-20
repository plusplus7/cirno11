# public-content-discovery Specification

## Purpose
Help visitors find published writing through searchable and shareable archives, related links, and route-specific discovery metadata.

## Requirements

### Requirement: Build-time article search
The system SHALL generate a versioned public search index from published posts and SHALL let visitors search titles, tags, summaries, dates, and normalized body text without calling an admin API.

#### Scenario: Visitor searches the archive
- **WHEN** a visitor submits a non-empty search query
- **THEN** the system displays ranked matching published posts with title, date, tags, and excerpt

#### Scenario: Search has no matches
- **WHEN** a visitor submits a query with no matching published posts
- **THEN** the system displays an explicit no-results state and a way to clear the query

#### Scenario: Draft exists in source content
- **WHEN** the search index is generated while unpublished drafts exist
- **THEN** the system MUST exclude draft titles, metadata, and body text from the public search artifact

### Requirement: Chronological archive navigation
The system SHALL generate year and month archive groupings from validated post dates and expose URL-addressable archive filters.

#### Scenario: Visitor selects an archive month
- **WHEN** a visitor opens a year/month archive URL
- **THEN** the system displays only published posts in that period and preserves the filter in the browser URL

### Requirement: Shareable tag and search state
The system SHALL synchronize public tag and search filters with URL query parameters and browser navigation history.

#### Scenario: Visitor shares a filtered URL
- **WHEN** another visitor opens a URL containing supported tag or query parameters
- **THEN** the system restores the same visible filter state and matching results

#### Scenario: Visitor uses browser navigation
- **WHEN** a visitor changes filters and then activates Back or Forward
- **THEN** the visible results and active controls match the restored URL

### Requirement: Related and adjacent post navigation
The system SHALL provide previous, next, and bounded related-post navigation for each published article.

#### Scenario: Visitor reaches the end of an article
- **WHEN** a published article has adjacent or tag-related posts
- **THEN** the page displays links computed only from published posts in deterministic order

### Requirement: Public discovery artifacts
The static build SHALL generate a sitemap, robots policy, and Atom or RSS feed from validated published content and the configured public base URL.

#### Scenario: Static build succeeds
- **WHEN** the public static build completes
- **THEN** the release contains valid discovery artifacts whose article URLs are canonical and contain no drafts

### Requirement: Route-aware metadata
Every generated public route document SHALL contain route-specific title, description, canonical URL, and Open Graph metadata, and the client SHALL keep document metadata correct during client-side navigation.

#### Scenario: Crawler requests an article route
- **WHEN** a crawler requests a generated published article URL without executing JavaScript
- **THEN** the returned HTML contains that article's metadata and canonical URL

### Requirement: Partitioned public content delivery
The system SHALL keep listing metadata separate from full article payloads and SHALL load a full body only when its article route is opened.

#### Scenario: Visitor opens a non-article route
- **WHEN** a visitor opens the home, archive, photo, Lab, or About route
- **THEN** the initial public data does not contain every rendered article body
