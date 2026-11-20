## ADDED Requirements

### Requirement: Search interaction feedback
The public blog search SHALL expose loading and result-match feedback while preserving the existing URL-addressable query and filter contract.

#### Scenario: Search data is loading
- **WHEN** a visitor enters or opens a supported search URL before the search artifact is ready
- **THEN** the page displays a deliberate loading state and does not incorrectly report zero matches

#### Scenario: Search results are displayed
- **WHEN** a query matches visible post title, summary, excerpt, or tag text
- **THEN** matching text is visibly highlighted using safely rendered text fragments and the current result count remains clear

#### Scenario: Visitor shares a search URL
- **WHEN** another visitor opens the URL containing the supported search and filter parameters
- **THEN** the same query and filters are restored without query text being interpreted as HTML

### Requirement: Public and owner bundle isolation
The public application SHALL load the owner workspace through a separate asynchronous route boundary and MUST exclude owner editor and release-management modules from public routes' initial dependency graph.

#### Scenario: Visitor opens a public route
- **WHEN** a visitor opens the home, blog, article, photography, Lab, or about route
- **THEN** the initial application assets do not download the owner workspace module or its editor and release-management dependencies

#### Scenario: Owner opens the admin route
- **WHEN** the owner opens the supported admin route
- **THEN** the page loads the owner chunk, displays an accessible loading state, and provides recovery if that chunk fails

### Requirement: Responsive presentation imagery
The public site SHALL serve generated responsive modern-image variants for designated presentation assets with intrinsic dimensions and an appropriate fallback.

#### Scenario: Browser supports a modern image format
- **WHEN** a visitor opens a page containing a designated responsive image
- **THEN** the browser can select an AVIF or WebP source appropriate to the rendered viewport and device density

#### Scenario: Image is below the initial viewport
- **WHEN** a content image is not part of the initial prominent visual
- **THEN** it is lazy-loaded with explicit dimensions so page layout remains stable

## MODIFIED Requirements

### Requirement: Editorial home overview
The public home page SHALL act as a content-driven, hierarchy-led editorial overview of the archive rather than a generic hero-only landing page or a grid of equally weighted cards.

#### Scenario: Visitor opens the home page
- **WHEN** a visitor opens `/`
- **THEN** the system displays recent published writing, archive rediscovery, photography and enabled Lab highlights, public archive statistics, and latest-update context from generated site data, emphasizing lead writing above supporting writing within the shared typography, spacing and color system

#### Scenario: Home page data is partially empty
- **WHEN** posts, photos, or enabled Lab tools are unavailable in generated site data
- **THEN** the system still displays a polished overview with clear section-specific empty or coming-soon treatment and no broken link

#### Scenario: Visitor navigates with a keyboard
- **WHEN** a visitor traverses home modules without a pointer
- **THEN** each actionable card has a logical focus order, visible focus treatment, and a descriptive accessible name

#### Scenario: Visitor scans different content types
- **WHEN** writing, photography, and Lab content are all available
- **THEN** each section uses a presentation suited to its content while remaining part of the same typography, spacing, and color system

### Requirement: Long-form article reading experience
The public blog detail page SHALL optimize rendered Markdown content for long Chinese and bilingual technical articles using a dedicated reading canvas that preserves a comfortable body measure independently of the desktop outline, and SHALL progressively enhance a readable static article.

#### Scenario: Visitor opens a blog detail page
- **WHEN** a visitor opens `/blog/:slug` for a published post
- **THEN** the system displays the title, date, tags, optional summary, reading statistics, outline when available, article body, and published-article context using a comfortable reading width and hierarchy

#### Scenario: Article contains technical content
- **WHEN** a rendered article contains headings, links, lists, code, preformatted blocks, images, blockquotes, or tables
- **THEN** the system styles and enhances those elements so they remain readable, keyboard operable where interactive, and visually contained on desktop and mobile

#### Scenario: Client enhancement is delayed or unavailable
- **WHEN** JavaScript has not loaded, article payload loading is delayed, or enhancement fails
- **THEN** the initial route document retains a readable published article body and recovery navigation without exposing duplicate content to assistive technology after enhancement succeeds

#### Scenario: Visitor opens a blog detail page on desktop
- **WHEN** a visitor opens `/blog/:slug` for a published post at a wide viewport
- **THEN** the general archive profile rail is omitted, the header and body align to the reading column, and the outline occupies a separate compact auxiliary track with a restrained gap

#### Scenario: Visitor reads with a desktop outline
- **WHEN** enough width exists to show both the outline and the target reading measure
- **THEN** the body remains approximately 65–75 characters wide and the outline does not compress it below that measure

#### Scenario: Available width cannot preserve both tracks
- **WHEN** the viewport or zoom level cannot preserve the outline track, gap, and target reading measure
- **THEN** the desktop outline is replaced by the accessible article-outline disclosure above the body without horizontal overflow

### Requirement: Responsive public layout
The public site SHALL adapt by available width to desktop and mobile viewports without overlapping text, broken navigation, hidden primary actions, document-level horizontal overflow, or unreadable content. The experimental `/lab/carriage` scene is exempt only from a dedicated mobile composition; its mobile guidance and canonical existing-blog fallback link MUST remain readable and actionable.

#### Scenario: Visitor uses a narrow viewport
- **WHEN** a visitor opens an ordinary public route other than `/lab/carriage` on a mobile-width viewport
- **THEN** the system stacks navigation, editorial modules, lists, metadata, responsive images, article outline controls, and article content into a readable layout without document-level horizontal overflow

#### Scenario: Visitor zooms text
- **WHEN** a visitor zooms an ordinary public page to 200 percent at a supported desktop viewport
- **THEN** core content and controls remain available without overlap or loss of function

#### Scenario: Visitor uses an intermediate viewport or zooms text
- **WHEN** available layout width falls between the desktop and mobile compositions or an ordinary public page is viewed at 200-percent zoom
- **THEN** components adapt to the available constraints without device detection and without squeezing multi-column content below its readable measure

#### Scenario: Visitor opens the carriage on mobile
- **WHEN** mobile access is detected on `/lab/carriage`
- **THEN** a small dismissible notice directs the visitor to the existing blog without forcing a redirect
- **AND** no mobile-specific carriage composition is required
