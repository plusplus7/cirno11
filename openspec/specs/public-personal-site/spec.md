# public-personal-site Specification

## Purpose
Define the public personal archive for writing, photography and Lab experiences, with accessible navigation and readable responsive presentation.

## Requirements

### Requirement: Public blog listing
The system SHALL provide a public blog listing generated from published Markdown posts and ordered by post date descending.

#### Scenario: Visitor opens blog list
- **WHEN** a visitor opens the public blog page
- **THEN** the system displays published posts in reverse chronological order

#### Scenario: Draft post is hidden
- **WHEN** a post has `published` set to false
- **THEN** the system MUST exclude the post from the public blog list

### Requirement: Public blog tag filtering
The system SHALL allow visitors to filter public blog posts by tag.

#### Scenario: Visitor selects a tag
- **WHEN** a visitor selects a tag on the blog page
- **THEN** the system displays only published posts containing that tag

### Requirement: Public blog detail
The system SHALL provide a public detail page for each published blog post using rendered Markdown content and post frontmatter metadata.

#### Scenario: Visitor opens a published post
- **WHEN** a visitor opens a published post detail route
- **THEN** the system displays the post title, date, tags, summary when available, and rendered Markdown body

#### Scenario: Visitor opens an unpublished post route
- **WHEN** a visitor opens a route for an unpublished post
- **THEN** the system MUST not expose the post content in the public site

### Requirement: Public photography gallery
The system SHALL provide a public photography gallery generated from photo metadata and local media references. The gallery list SHALL display thumbnail images when thumbnail metadata is available, and SHALL allow visitors to open the preserved original image in a modal view that fits within the browser viewport.

#### Scenario: Visitor opens photography page
- **WHEN** a visitor opens the photography page
- **THEN** the system displays photography entries with thumbnail image, title, shooting date, and shooting location

#### Scenario: Visitor opens original photo
- **WHEN** a visitor selects a photo from the photography gallery
- **THEN** the system opens a modal displaying the original image constrained to the current browser viewport

#### Scenario: Visitor closes original photo
- **WHEN** a visitor closes the open photo modal
- **THEN** the system returns the visitor to the photography gallery without navigating away from the page

#### Scenario: Visitor views legacy photo without thumbnail
- **WHEN** a visitor opens the photography page and a photo entry has no thumbnail reference
- **THEN** the system still displays the photo entry using the original image as a fallback

### Requirement: Public photography date grouping
The system SHALL group or filter photography entries by shooting date on the public photography page.

#### Scenario: Visitor browses by date
- **WHEN** a visitor browses the photography page
- **THEN** the system presents entries organized by date so photos from the same date can be viewed together

### Requirement: Public lab gallery
The system SHALL provide a public lab page showing configured tools as image, name, and description panels.

#### Scenario: Visitor opens lab page
- **WHEN** a visitor opens the lab page
- **THEN** the system displays each enabled lab item with its image, name, and description

### Requirement: Lab panel navigation
The system SHALL support lab panels that either navigate to an external URL, navigate to an internal application route, or open a Markdown-backed lab detail page.

#### Scenario: Visitor opens an external tool
- **WHEN** a visitor activates a lab panel configured with an external URL
- **THEN** the system navigates to the configured external URL

#### Scenario: Visitor opens an internal tool
- **WHEN** a visitor activates a lab panel configured with an internal route
- **THEN** the system navigates to the configured internal route

#### Scenario: Visitor opens a Markdown lab page
- **WHEN** a visitor activates a lab panel configured as a Markdown page
- **THEN** the system opens the generated `/lab/:id` page for that lab item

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

### Requirement: Polished photography and lab sections
The public photography and lab pages SHALL look intentional whether they contain entries or are currently empty.

#### Scenario: Visitor opens photography page with entries
- **WHEN** a visitor opens `/photos` and generated photo entries exist
- **THEN** the system displays date-grouped photography with image, title, date, and location hierarchy

#### Scenario: Visitor opens photography page without entries
- **WHEN** a visitor opens `/photos` and no generated photo entries exist
- **THEN** the system displays a polished empty state that preserves the section identity

#### Scenario: Visitor opens lab page with entries
- **WHEN** a visitor opens `/lab` and enabled lab tools exist
- **THEN** the system displays lab entries with image, destination type, name, description, and clear navigation affordance

#### Scenario: Visitor opens lab page without entries
- **WHEN** a visitor opens `/lab` and no enabled lab tools exist
- **THEN** the system displays a polished empty state that preserves the section identity

### Requirement: Responsive public layout
The public site SHALL adapt by available width without overlapping text, broken navigation, unreadable content, hidden primary actions, or document-level horizontal overflow. The experimental `/lab/carriage` scene is exempt only from a dedicated mobile composition in its initial version; its mobile guidance notice and canonical existing-blog fallback link MUST remain readable and actionable.

#### Scenario: Visitor uses a narrow viewport
- **WHEN** a visitor opens an existing public route other than `/lab/carriage` on a mobile-width viewport
- **THEN** the system prioritizes page content, stacks or discloses secondary controls, and keeps primary actions, navigation, metadata, images, and article content readable without horizontal overflow

#### Scenario: Visitor uses an intermediate viewport or zooms text
- **WHEN** available layout width falls between the desktop and mobile compositions or an ordinary public page is viewed at 200-percent zoom
- **THEN** components adapt to the available constraints without device detection and without squeezing multi-column content below its readable measure

#### Scenario: Visitor opens the carriage on mobile
- **WHEN** mobile access is detected on `/lab/carriage`
- **THEN** a small dismissible notice directs the visitor to the existing blog without forcing a redirect
- **AND** no mobile-specific carriage composition is required

### Requirement: Public friend links in aside
The public site SHALL render enabled friend links from generated site data in the non-home archive aside, with each link showing an avatar-sized icon, a display name, and navigation to the configured URL without requiring an admin API call.

#### Scenario: Visitor views a page with friend links
- **WHEN** a visitor opens a non-home public route and generated site data contains enabled friend links
- **THEN** the aside displays a friend-link section with each enabled link's icon, display name, and destination link

#### Scenario: Disabled friend link is hidden
- **WHEN** a friend link is stored with `enabled` set to false
- **THEN** the public aside MUST exclude that friend link from generated visitor-facing output

#### Scenario: No friend links are available
- **WHEN** generated site data contains no enabled friend links
- **THEN** the public layout remains polished and does not show a broken or empty friend-link list

### Requirement: Public lab Markdown detail
The system SHALL provide a public detail page for each enabled Markdown lab item using rendered Markdown content.

#### Scenario: Visitor opens an enabled Markdown lab page
- **WHEN** a visitor opens `/lab/:id` for an enabled Markdown lab item
- **THEN** the system displays the lab item title, description, image, and rendered Markdown body

#### Scenario: Visitor opens a missing or disabled Markdown lab page
- **WHEN** a visitor opens `/lab/:id` for a missing, disabled, or non-page lab item
- **THEN** the system does not expose page body content and displays a deliberate not-found state

### Requirement: Standalone Mysterious Space lab game
The public site SHALL serve the existing Mysterious Space game as standalone same-origin HTTPS documents under `/lab/mysterious_space/`, preserving both puzzles, keyboard controls, the completion document and local image, font and Three.js dependencies. Navigation into this directory SHALL use native document navigation, and later static publishes SHALL retain these documents and assets.

#### Scenario: Visitor enters the standalone game
- **WHEN** a visitor activates the game's entry from the Lab page or home Lab selection
- **THEN** the browser loads the standalone game document at the same HTTPS origin rather than substituting the SPA shell, and its dependencies use that origin

#### Scenario: Visitor plays an existing puzzle
- **WHEN** a visitor opens either preserved puzzle
- **THEN** its original keyboard controls and rendering dependencies remain available, and the completion document remains reachable

#### Scenario: Owner republishes the site
- **WHEN** the owner creates a later verified static release
- **THEN** the game directory and local dependencies remain in that release without changing unrelated Lab metadata or disabling the ordinary site's routing

### Requirement: Optional carriage entry
The site SHALL expose a labeled experimental `/lab/carriage` entry from home and Lab while retaining ordinary home, blog, photo, Lab and about navigation. The ready scene SHALL use a physical return object to `/`, without an external page header or return-link menu. Loading, error, mobile-guidance and missing-return-object states SHALL retain a readable canonical `/blog` fallback link.

#### Scenario: Visitor discovers the experiment
- **WHEN** a visitor opens the existing home or Lab page
- **THEN** an entry identifies the train carriage as an experimental experience
- **AND** ordinary content navigation remains directly usable

#### Scenario: Visitor returns to the archive
- **WHEN** a visitor follows the canonical existing-blog fallback link from a loading, error, mobile-guidance or missing-return-object state
- **THEN** `/blog` opens without requiring scene interaction

#### Scenario: Visitor leaves the ready scene
- **WHEN** a visitor activates the physical return object in the normal fullscreen scene
- **THEN** `/` opens and ordinary homepage document scrolling is restored

#### Scenario: Visitor reloads the experimental address
- **WHEN** a visitor opens or reloads `/lab/carriage` directly
- **THEN** the experiment entry loads rather than an unrelated Lab item or not-found page

### Requirement: Animated homepage carriage entrance
The existing homepage SHALL remain the principal entry and retain its normal article/photo/navigation content. Its current window-side wolf hero picture SHALL become an accessible direct link to `/lab/carriage`, showing a hover/focus invitation. Only outside scenery SHALL pan slowly with smooth alternate turnaround, and the wolf SHALL occasionally blink; poles, shake and sway SHALL be absent from this homepage image.

#### Scenario: Visitor discovers and enters the carriage
- **WHEN** the hero is hovered or keyboard focused
- **THEN** an invitation identifies entry to the carriage
- **AND** activation navigates directly to `/lab/carriage`, while native modified-link behavior remains available

#### Scenario: Homepage movement is immediately perceptible
- **WHEN** a desktop visitor watches the hero for its first two seconds
- **THEN** the scenery moves visibly at the rendered image scale, with smooth turnaround and a stationary interior
- **AND** the invitation uses period-inspired serif lettering, paper and fine-rule detail while retaining legibility and hover/focus behavior

#### Scenario: Motion is reduced or unavailable
- **WHEN** reduced motion is preferred, the tab/image is inactive, or an animation asset fails
- **THEN** the hero remains a readable stable illustration and usable link
- **AND** browsing the homepage without deliberate entrance intent does not load the full carriage module, its data, object sprites or interior artwork

### Requirement: Responsive cover presentation
Public home, archive cards and article headers SHALL use bounded responsive cover derivatives instead of fetching original covers for presentation. Original cover references and article bodies/media SHALL remain intact. Client and static article presentation SHALL agree on generated URLs.

#### Scenario: Visitor views an image-bearing article card
- **WHEN** a home/list card or article header with a valid generated cover appears
- **THEN** the browser selects an appropriately sized generated variant without requesting the original cover
- **AND** the selected960px modern cover is at most120,000 bytes and the largest modern variant at most250,000 bytes

#### Scenario: Optional cover cannot be safely prepared
- **WHEN** the cover source is unsupported, unavailable or fails bounded validation
- **THEN** a redacted diagnostic is recorded and the optional cover is omitted or replaced by a stable unavailable presentation
- **AND** the browser does not silently fetch the full original as fallback

#### Scenario: Content is withdrawn
- **WHEN** an article is removed or unpublished and the site is rebuilt
- **THEN** its derivative references and files are absent from the new public output unless another public item still references them

### Requirement: Safe cover preparation
Build-time cover preparation MUST enforce safe source destinations, bounded downloads/decoding and normal TLS validation. Private destinations, path escapes and credential leakage MUST be rejected. Reusable image caching SHALL not rewrite owner source URLs or expose signed queries in filenames or diagnostics.

#### Scenario: Source redirects to a private address or exceeds limits
- **WHEN** preparation encounters a private destination, unsafe local path, invalid redirect, oversized response or invalid image
- **THEN** the source is rejected before unsafe access or unbounded processing
- **AND** public output and diagnostics contain no extracted private data or URL credentials

### Requirement: Early critical image discovery
The homepage hero and direct-entry carriage opening images SHALL be discoverable before waiting for their interactive renderer. Critical image hints SHALL match displayed variants and avoid duplicate transfers. Unrelated routes SHALL not preload room artwork.

#### Scenario: Visitor opens the homepage or carriage directly
- **WHEN** the home document is processed or desktop eligibility is established by the lightweight direct-room entry
- **THEN** its critical image can begin loading before the full interactive scene is initialized
- **AND** the same selected image is reused when rendered without a second equivalent download

#### Scenario: Phone opens the carriage address
- **WHEN** direct access is classified for phone guidance
- **THEN** the readable guidance appears without unconditional heavy room-image preloads

#### Scenario: Visitor uses ordinary article or gallery routes
- **WHEN** an ordinary route loads without carriage intent
- **THEN** it does not request carriage scene code, data or artwork

### Requirement: Staged carriage presentation
The opening interior, first landscape, public metadata and all initially visible objects SHALL have priority over later decorative states. Eye blinking SHALL use a registered local patch. Later scenery SHALL retain continuous opaque coverage when loading is slow or fails.

#### Scenario: Visitor enters the carriage for the first time
- **WHEN** initial room assets begin loading
- **THEN** a usable opening scene is prioritized before inactive snow/sea landscapes or unnecessary full-frame animation variants
- **AND** every initially visible content object/photo remains visible and actionable without altering its source reference

#### Scenario: Later landscape is unavailable
- **WHEN** a later scene has not loaded at its scheduled transition or its request fails
- **THEN** the current loaded landscape remains visible with no blank window or broken-image frame

#### Scenario: Motion is inactive
- **WHEN** the document is hidden, reduced motion is preferred or data-saving policy applies
- **THEN** unnecessary speculative decorative transfers are suppressed while current scene content and navigation remain usable

### Requirement: Intent-gated carriage prefetch
Homepage visits SHALL remain isolated from room resources until deliberate entry intent. A150ms entrance hover dwell or keyboard focus SHALL permit bounded deduplicated prefetch of entry/scene code and opening artwork, except for data-saving, known slow-2g/2g or mobile-guidance users. Prefetch failure SHALL not prevent later normal entry.

#### Scenario: Visitor reads the homepage without entry intent
- **WHEN** the homepage loads or the illustration merely becomes visible
- **THEN** no full-room resources are requested

#### Scenario: Visitor expresses intent and enters
- **WHEN** an eligible visitor dwells over or focuses the entrance and then activates it
- **THEN** prefetched critical resources are reused without duplicate fetching
- **AND** later decorative states and the full room collection are not speculatively downloaded

#### Scenario: Speculation is inappropriate or fails
- **WHEN** data saving/mobile guidance/known slow connectivity applies or a speculative download fails
- **THEN** speculative loading is skipped or safely abandoned and the real link, retry and mobile guidance still work

### Requirement: Reproducible loading budgets
Public builds SHALL pass cold/warm/direct-entry/SPA-entry performance checks against fixed content and the controlled profile specified in design.md. Initial JS SHALL remain within270,000 raw bytes. Passing timing measurements MUST include real requested image bytes and initially visible content, without blocked resources or hidden visual regressions.

#### Scenario: Cold transfer budgets are checked
- **WHEN** a1440x900/DPR1 cold homepage without entry intent and the full critical room dependency set are measured
- **THEN** total settled homepage encoded bodies are at most600,000 bytes and the room critical set at most1,800,000 bytes
- **AND** the critical set includes all initially visible props/photos, not only the background

#### Scenario: Controlled five-run timing gates are checked
- **WHEN** five cold runs use150ms added RTT,200,000 bytes/s download,93,750 bytes/s upload and4x CPU on the same repeatable production-build origin
- **THEN** median home LCP is at most2.5s, median direct-room and click-to-room first-frame readiness at most3.5s, and full initial room presentation at most12s
- **AND** measured CLS is at most0.1 and SPA entry uses activation-to-painted-frame timing rather than post-interaction LCP

#### Scenario: Visual and content regressions are checked
- **WHEN** optimized artwork/loading is exercised at desktop/mobile sizes and animation phases
- **THEN** original article HTML/inline images, photo identities, atlas mappings, source mask/eye registration, silhouettes/shadows, navigation, physical return to `/`, motion pauses and recovery are preserved
- **AND** homepage perceived scenery movement and classical invitation remain consistent with the deployed design

#### Scenario: Public results are reported
- **WHEN** before/after public measurements are delivered
- **THEN** network conditions, sample count, cold/warm state and relevant variance are recorded separately from controlled acceptance
- **AND** resource-budget compliance is not presented as an unmeasured worldwide loading-time guarantee

### Requirement: Recoverable initial object artwork
Initial visible-object image failures SHALL retain content access and expose an explicit retry after connectivity returns. Missing or failed artwork SHALL NOT satisfy full initial-room readiness.

#### Scenario: A visible prop transfer fails then recovers
- **WHEN** a visible prop image fails and the visitor restores connectivity and retries its artwork
- **THEN** all initial object images are retried within the existing room, its content controls and physical home exit remain usable, and full readiness is reached only after successful decoding
- **AND** failed public measurement attempts remain reported rather than replaced

### Requirement: Compact homepage experiment navigation
The homepage SHALL replace the two long experimental entry sentences with small carriage and radio icon links immediately after its article/photo/about archive links. The icons SHALL open `/lab/carriage` and `/lab/reading-radio`, expose names identifying them as experiments on hover/focus and to assistive technology, and provide at least 44px targets without horizontal overflow.

#### Scenario: Visitor chooses an experiment
- **WHEN** a visitor views homepage archive navigation
- **THEN** carriage and radio icon links appear to the right of the ordinary archive links, the long entry sentences are absent, and existing destinations and the hero carriage entrance remain usable

#### Scenario: Visitor navigates by keyboard
- **WHEN** either icon link receives keyboard focus
- **THEN** its name is visible, focus is clearly indicated, and Enter opens the matching experiment while modified-link behavior remains native

### Requirement: Restrained experiment icon motion
The icons SHALL animate subtly while visible, pause when offscreen or the document is hidden, and remain static with reduced-motion preferences. The icons SHALL not load experiment modules or artwork merely by appearing on the homepage.

#### Scenario: Motion is available
- **WHEN** the icons are visible in an active document without reduced-motion preference
- **THEN** the carriage and radio visibly animate without changing navigation layout

#### Scenario: Motion is inappropriate
- **WHEN** reduced motion is requested, the icons leave the viewport, or the document is hidden
- **THEN** their animation stops while the links remain usable
