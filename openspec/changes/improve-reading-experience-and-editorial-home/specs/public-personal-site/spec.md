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
The public home page SHALL act as a content-driven editorial overview of the archive rather than a generic hero-only landing page.

#### Scenario: Visitor opens the home page
- **WHEN** a visitor opens `/`
- **THEN** the system displays recent published writing, archive rediscovery, photography and enabled Lab highlights, public archive statistics, and latest-update context from generated site data

#### Scenario: Home page data is partially empty
- **WHEN** posts, photos, or enabled Lab tools are unavailable in generated site data
- **THEN** the system still displays a polished overview with clear section-specific empty or coming-soon treatment and no broken link

#### Scenario: Visitor navigates with a keyboard
- **WHEN** a visitor traverses home modules without a pointer
- **THEN** each actionable card has a logical focus order, visible focus treatment, and a descriptive accessible name

### Requirement: Long-form article reading experience
The public blog detail page SHALL optimize rendered Markdown content for long Chinese and bilingual technical articles and SHALL progressively enhance a readable static article.

#### Scenario: Visitor opens a blog detail page
- **WHEN** a visitor opens `/blog/:slug` for a published post
- **THEN** the system displays the title, date, tags, optional summary, reading statistics, outline when available, article body, and published-article context using a comfortable reading width and hierarchy

#### Scenario: Article contains technical content
- **WHEN** a rendered article contains headings, links, lists, code, preformatted blocks, images, blockquotes, or tables
- **THEN** the system styles and enhances those elements so they remain readable, keyboard operable where interactive, and visually contained on desktop and mobile

#### Scenario: Client enhancement is delayed or unavailable
- **WHEN** JavaScript has not loaded, article payload loading is delayed, or enhancement fails
- **THEN** the initial route document retains a readable published article body and recovery navigation without exposing duplicate content to assistive technology after enhancement succeeds

### Requirement: Responsive public layout
The public site SHALL adapt to desktop and mobile viewports without overlapping text, broken navigation, document-level horizontal overflow, or unreadable content.

#### Scenario: Visitor uses a narrow viewport
- **WHEN** a visitor opens any public route on a mobile-width viewport
- **THEN** the system stacks navigation, editorial modules, lists, metadata, responsive images, article outline controls, and article content into a readable layout without document-level horizontal overflow

#### Scenario: Visitor zooms text
- **WHEN** a visitor zooms the public page to 200 percent at a supported desktop viewport
- **THEN** core content and controls remain available without overlap or loss of function
