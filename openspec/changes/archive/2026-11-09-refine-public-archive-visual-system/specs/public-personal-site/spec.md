## MODIFIED Requirements

### Requirement: Public archive identity
The public site SHALL present a coherent personal archive identity inspired by the existing `+7 | 加七` blog, using an annotated field-archive visual language, concise semantic navigation, and contextual profile or link information.

#### Scenario: Visitor opens any public route
- **WHEN** a visitor opens a public route
- **THEN** the system displays a consistent site identity, semantic public navigation, and archive-oriented visual treatment

#### Scenario: Visitor needs context about the site owner
- **WHEN** a visitor views the public shell or home page
- **THEN** the system displays concise profile or contextual information without requiring an admin API call or placing a large repeated profile panel before mobile route content

### Requirement: Editorial home overview
The public home page SHALL act as a hierarchy-led editorial overview of the archive rather than a generic hero-only landing page or a grid of equally weighted cards.

#### Scenario: Visitor opens the home page
- **WHEN** a visitor opens `/`
- **THEN** the system emphasizes lead writing, presents supporting recent writing at lower visual weight, and includes photography, Lab, archive navigation, and archive metadata such as counts or latest update information

#### Scenario: Visitor scans different content types
- **WHEN** writing, photography, and Lab content are all available
- **THEN** each section uses a presentation suited to its content while remaining part of the same typography, spacing, and color system

#### Scenario: Home page data is partially empty
- **WHEN** posts, photos, or Lab tools are unavailable in generated site data
- **THEN** the system still displays a polished overview with section-specific empty treatment that does not resemble an arbitrary generic card

### Requirement: Enhanced blog browsing presentation
The public blog list SHALL provide a polished browsing experience for long-running archive content with clear date, title, excerpt, tag, result, and active-filter hierarchy while preserving shareable search and archive URLs.

#### Scenario: Visitor opens blog list
- **WHEN** a visitor opens `/blog`
- **THEN** the system displays published posts with readable titles, dates, excerpts when available or derived, and visible tags using rule- and alignment-led editorial rows

#### Scenario: Visitor filters the archive
- **WHEN** a visitor searches or selects a tag, year, or month filter
- **THEN** the system preserves the filter in the URL, exposes the active filter and matching result count, and provides a clear reset path

#### Scenario: Visitor filters by tag
- **WHEN** a visitor selects a tag filter
- **THEN** the system highlights the active filter and displays the matching post count or an equivalent clear filtered state

#### Scenario: Visitor opens the archive on a narrow viewport
- **WHEN** a visitor opens `/blog` near 390 CSS pixels wide
- **THEN** secondary owner context and the full set of available filters do not push the result summary and first article behind multiple screens of controls

#### Scenario: Filter has no visible results
- **WHEN** selected filters produce no visible posts
- **THEN** the system displays a deliberate empty state that distinguishes no results from loading or search-index failure

### Requirement: Long-form article reading experience
The public blog detail page SHALL optimize rendered Markdown content for long Chinese and bilingual technical articles using a dedicated reading canvas that preserves a comfortable body measure independently of the desktop outline.

#### Scenario: Visitor opens a blog detail page
- **WHEN** a visitor opens `/blog/:slug` for a published post
- **THEN** the system displays the title, date, tags, optional summary, and body using an article layout with comfortable reading width and hierarchy

#### Scenario: Visitor opens a blog detail page on desktop
- **WHEN** a visitor opens `/blog/:slug` for a published post at a wide viewport
- **THEN** the general archive profile rail is omitted, the header and body align to the reading column, and the outline occupies a separate compact auxiliary track with a restrained gap

#### Scenario: Visitor reads with a desktop outline
- **WHEN** enough width exists to show both the outline and the target reading measure
- **THEN** the body remains approximately 65–75 characters wide and the outline does not compress it below that measure

#### Scenario: Available width cannot preserve both tracks
- **WHEN** the viewport or zoom level cannot preserve the outline track, gap, and target reading measure
- **THEN** the desktop outline is replaced by the accessible article-outline disclosure above the body without horizontal overflow

#### Scenario: Article contains technical content
- **WHEN** a rendered article contains headings, links, lists, code, preformatted blocks, images, blockquotes, or tables
- **THEN** the system styles those elements so they remain readable and visually contained on desktop and mobile

### Requirement: Responsive public layout
The public site SHALL adapt by available width without overlapping text, broken navigation, unreadable content, hidden primary actions, or document-level horizontal overflow.

#### Scenario: Visitor uses a narrow viewport
- **WHEN** a visitor opens any public route on a mobile-width viewport
- **THEN** the system prioritizes page content, stacks or discloses secondary controls, and keeps navigation, metadata, images, and article content readable without horizontal overflow

#### Scenario: Visitor uses an intermediate viewport or zooms text
- **WHEN** available layout width falls between the desktop and mobile compositions or the page is viewed at 200-percent zoom
- **THEN** components adapt to the available constraints without device detection and without squeezing multi-column content below its readable measure
