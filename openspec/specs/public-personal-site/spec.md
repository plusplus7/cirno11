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
The system SHALL allow visitors to filter public blog posts by tag and SHALL represent the active tag in a shareable URL.

#### Scenario: Visitor selects a tag
- **WHEN** a visitor selects a tag on the blog page
- **THEN** the system displays only published posts containing that tag and updates the browser URL

#### Scenario: Visitor opens a tag URL
- **WHEN** a visitor opens a supported tag-filter URL directly
- **THEN** the matching tag is active and only matching published posts are displayed

### Requirement: Public blog detail
The system SHALL provide a public detail page for each published blog post using a separately loaded rendered payload and post metadata.
The visible article header SHALL show an available summary only when it adds text distinct from the opening paragraphs.

#### Scenario: Visitor opens a published post
- **WHEN** a visitor opens a published post detail route
- **THEN** the system displays the post title, date, tags, distinct summary when available, rendered Markdown body, and adjacent or related navigation

#### Scenario: Visitor opens an unpublished post route
- **WHEN** a visitor opens a route for an unpublished post
- **THEN** the system MUST not expose the post metadata or content in HTML, generated manifests, search artifacts, or article payloads

#### Scenario: 摘要与开头重复或部分相似
- **WHEN** 同一篇文章通过静态 HTML 直达或客户端导航打开
- **THEN** 如果摘要全文与正文开头一个或多个完整段落仅有空白差异，保留完整正文并省略页首重复摘要；如果仅部分相似或是独立导语，则保留摘要和正文
- **AND** 列表预览与文章描述元数据仍可使用摘要

#### Scenario: 文章请求乱序
- **WHEN** 读者从相邻文章返回，且先前请求稍后才响应
- **THEN** 当前地址、标题、页面描述和可见正文继续对应当前文章

#### Scenario: 文章异步脚本加载失败
- **WHEN** 文章页面脚本或阅读增强脚本加载失败
- **THEN** 页面脚本失败时保留站点导航和重试操作，直达文章的静态正文仍可阅读
- **AND** 阅读增强脚本失败时保留已加载的完整正文和文章导航

### Requirement: Public photography gallery
The public gallery SHALL use photo metadata and local or Azure media references. Gallery and homepage lists SHALL prefer local thumbnails and fall back to originals. Visitors SHALL be able to open the original in a viewport-sized modal and close it within the gallery. The modal SHALL load Azure originals directly from their saved SAS URLs.

#### Scenario: Visitor opens photography page
- **WHEN** a visitor opens the photography page
- **THEN** the system displays photography entries with thumbnail image, title, shooting date, and shooting location

#### Scenario: Visitor opens Azure-hosted original
- **WHEN** a visitor selects an Azure-backed photo from the gallery
- **THEN** the system opens the focused view using the Azure Blob SAS original without proxying or persisting the original on the VPS

#### Scenario: Azure photo thumbnail is missing after publication
- **WHEN** a visitor's request for an Azure-backed photo's local thumbnail fails
- **THEN** the public client attempts the Azure original once as a visual fallback without requesting server-side thumbnail generation

#### Scenario: Photo has no usable thumbnail or original
- **WHEN** both the thumbnail and its original image fail to load
- **THEN** the public client stops retrying and presents a stable unavailable-image state without a request loop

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

### Requirement: Markdown image attributes remain data

公开文章和站主预览 SHALL 使用一致的图片安全规则。受支持的图片属性 SHALL 作为数据输出，且不得改变图片元素之外的 HTML 结构。

#### Scenario: Image includes ordinary punctuation and accessible text
- **WHEN** 合法图片的说明含引号、符号或非 ASCII 字符
- **THEN** 预览、文章数据和预渲染页面都保留说明文本和原有页面结构

#### Scenario: Image markup contains an unsupported attribute or URL
- **WHEN** 输入包含事件属性或不受支持的 URL 协议
- **THEN** 页面不会输出该事件属性或生成对应的活动图片链接

### Requirement: 按作品数量编排摄影日期组
相册 SHALL 按拍摄日倒序陈列公开作品，将日期信息置于照片上方，使单张和双张风景照充分利用画廊宽度。

#### Scenario: 桌面比较同日两张风景照
- **WHEN** 在 1440×900 CSS 像素下浏览同日同地的《脚凳峰》和《库克山 日照金山》
- **THEN** 两张照片并排，各自图像宽度至少 420 CSS 像素，组头只出现一次日期和共用地点，每张作品都有自己的标题

#### Scenario: 单张、竖幅与较大日期组
- **WHEN** 某日只有一张照片，或同日有三张以上、不同画幅或不同地点的照片
- **THEN** 单张横幅使用独立大图位，在上述桌面视口图像宽度至少 640 CSS 像素；竖幅完整呈现；多张作品按序排布，每张作品与其实际地点对应

#### Scenario: 手机浏览
- **WHEN** 在 390 CSS 像素宽度浏览任一日期组
- **THEN** 照片按单列展示，按原比例呈现完整画面，标题和地点可换行，页面没有横向滚动

### Requirement: 照片有可直达的作品地址
首页摄影缩略图和相册作品 SHALL 使用包含稳定公开照片 ID 的地址打开同一张原图。普通相册入口仍为 `/photos`。

#### Scenario: 首页点图、分享或刷新
- **WHEN** 点击首页《库克山 日照金山》、在新标签页打开其链接或刷新 `/photos?photo=<id>`
- **THEN** 相册打开指定 ID 的弹层，呈现该作品的标题、地点、日期和原图；存在已发布 EXIF 时按当前顺序显示，缺失时省略该行

#### Scenario: 失效链接
- **WHEN** 链接的照片 ID 为空、不存在或未公开
- **THEN** 显示可浏览的公开相册或既有空状态，既不打开其他照片，也不请求该 ID 的原图

#### Scenario: 浏览器后退与前进
- **WHEN** 在相册列表打开一张照片后按浏览器后退，再按前进
- **THEN** 后退回到刚才的列表位置，前进重新打开同一作品
- **AND** 从首页直接点图后按浏览器后退，返回首页

### Requirement: 原图弹层的键盘操作
原图弹层 SHALL 管理焦点，使访客能在当前作品上完成打开、查看、关闭和继续浏览。

#### Scenario: 键盘打开与关闭
- **WHEN** 在相册聚焦缩略图并按 Enter
- **THEN** 可见焦点移到弹层内，Tab 与 Shift+Tab 均留在弹层中，背景列表不可操作
- **AND** 按 Escape 或激活有可访问名称的关闭按钮，回到列表中同一缩略图，焦点可见

#### Scenario: 直接进入或原图加载失败
- **WHEN** 从首页或分享链接进入弹层，或原图尚在加载、加载失败
- **THEN** 关闭按钮始终可用，关闭后地址恢复为相册列表，同一作品的缩略图进入视野并获得焦点

### Requirement: 杂物间按统一目录展示入口
杂物间 SHALL 按公开目录的顺序展示已启用项目，为每项呈现预览图、名称、可用简介和真实目的地址。旅行车厢、Caeloris 和沿途阅读电台与其他项目使用同一目录。

#### Scenario: 桌面发现实验
- **WHEN** 打开桌面版 `/lab`
- **THEN** 入口按目录顺序展示；已启用的旅行车厢、Caeloris 和电台分别保留 `/lab/carriage`、`/lab/caeloris/` 和 `/lab/reading-radio` 目的地址
- **AND** 浏览入口页时加载项目预览，进入后才请求实验场景资源

#### Scenario: 手机选择实验
- **WHEN** 在 390 CSS 像素宽度打开杂物间
- **THEN** 单列卡片保持与桌面一致的目录顺序，阅读及键盘顺序一致，已启用的车厢入口提示更适合电脑浏览

#### Scenario: 隐藏项目与空状态
- **WHEN** 某个项目未启用，或目录没有已启用项目
- **THEN** 未启用项目不出现，包括实验；没有已启用项目时显示目录空状态
- **AND** 已启用项目保留外链、站内独立工具和 Markdown 详情页各自的导航行为

### Requirement: 手机首页首屏同时呈现作者和最新文章
手机首页 SHALL 保留“我是加七”和完整可点击的红狼车窗插画，精简重复自介，将文章、标签、照片、Lab 数量与最近更新移近归档入口。

#### Scenario: 首页采用精简版排版
- **WHEN** 读者打开首页
- **THEN** 自介和三个栏目直接显示中文标题，省略重复英文副标；车窗插画和栏目之间用留白分组，同一列表的相邻条目保留细线，归档入口使用一条淡线

#### Scenario: 用走查时的真实标题验收
- **WHEN** 使用《新西兰南岛六日：从风暴峡湾到库克山的星空》作为最新文章，在 390×844 CSS 像素、默认字号、滚动位置为零打开首页
- **THEN** 完整插画和完整可点击标题均在可视区内；插画仍可进入旅行车厢，归档处的统计可达且与已发布数据一致

#### Scenario: 更长标题、大字号或空归档
- **WHEN** 换用更长标题、增大字号或没有公开文章
- **THEN** 有文章时标题自然换行并可滚动读完；空归档显示现有写作空状态；插画保持比例，导航可操作

### Requirement: 写作预览提供干净的摘要
首页写作区和文章列表 SHALL 优先使用作者摘要，缺省时使用正文摘录，并从展示文本中排除历史文章分隔符。

#### Scenario: 历史文章含有分隔符
- **WHEN** 预览文本由含独立分隔标记的文章生成，例如《Clawclamp 技术白皮书》预览里露出的 `!-- more --` 或原始 `<!-- more -->`
- **THEN** 两个页面都呈现可读预览，正常文本、代码示例里的字面内容和原文保留

### Requirement: Explicit public not-found experience
The public site SHALL distinguish unsupported routes from the homepage and SHALL provide a not-found document and recovery navigation.

#### Scenario: Visitor opens an unknown route
- **WHEN** a visitor opens a URL that does not match a supported public page, published article, or published Lab detail in a release that supports complete route documents
- **THEN** the document request returns HTTP 404 and the visitor sees a not-found state with a way to navigate back

#### Scenario: Older release is restored
- **WHEN** SRE rolls back to a retained release without generated Lab detail documents
- **THEN** its published Lab detail pages remain available through the compatibility fallback, and missing article URLs still return HTTP 404

### Requirement: Per-route article loading state
The public article route SHALL display deliberate loading and failure states while fetching its partitioned payload.

#### Scenario: Article payload cannot be loaded
- **WHEN** a published-looking article route has a missing or unreadable payload
- **THEN** the system displays a recoverable error without exposing draft or admin content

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

### Requirement: Frozen current-version frontend baseline
Frontend refactor acceptance SHALL preserve the original pre-refactor baseline as historical evidence. After independent features have landed, the final candidate SHALL be compared with a frozen build of the same current feature set before the acceptance fixes, using identical published content, media, toolchain, compilation settings and controlled measurement conditions. Reviewed dependency-sharing rules MAY differ to remove duplicated async code.

#### Scenario: Baseline is prepared
- **WHEN** implementation is about to change frontend structure or formatting
- **THEN** the baseline source revision and dirty patch if any, dependency lock, runtime, browser, content and media identities, build inventory and measurement code are recorded and preserved
- **AND** baseline and candidate use identical inputs, compression, caching, viewport, network and CPU profiles

#### Scenario: Refactoring reveals duplicated asynchronous dependencies
- **WHEN** emitted graph inspection proves a pure dependency is duplicated across existing asynchronous features
- **THEN** the candidate may share that dependency through a documented async cache group while preserving route-gated loading
- **AND** the unchanged baseline, every relative size/transfer/timing gate and existing absolute budgets still apply without an allowance for additional chunks

#### Scenario: Comparison cannot be reproduced
- **WHEN** required content, media, dependencies or comparable measurements are missing or change during comparison
- **THEN** performance acceptance remains incomplete and no historical or different-content result is substituted as proof

### Requirement: Frontend bundle size non-regression
For equivalent content and build settings, the candidate SHALL stay within relative and absolute JavaScript and CSS byte budgets. Inventory counts each entry's initial dependency set and the reachable asynchronous asset union separately.

#### Scenario: Code or styles move between chunks
- **WHEN** a refactor changes chunk names, boundaries or shared dependencies
- **THEN** comparisons follow actual emitted dependencies, count each asset once within a set and include vendor/shared files
- **AND** a smaller initial chunk does not compensate for an increased asynchronous asset union, nor does a smaller route compensate for another route's increase

#### Scenario: Size regresses within an absolute budget
- **WHEN** any required raw or gzip JS or CSS comparison exceeds the baseline despite passing the existing absolute budget
- **THEN** size acceptance fails when the candidate exceeds the allowed relative increase or any absolute budget
- **AND** relative increases are capped at 2,048 raw and 1,024 gzip bytes for each asset class
- **AND** the absolute limits are 270,000 initial raw JS bytes, 550,000 raw / 150,000 gzip async JS bytes and 60,000 raw / 16,000 gzip async CSS bytes

#### Scenario: An owner prepares a Caeloris track upload
- **WHEN** a visitor browses public pages or an owner opens the ordinary workspace, the Caeloris tab, or its file picker
- **THEN** the track parser stays outside those requests until explicit submission
- **AND** the deferred common dependency set stays within 24,576 raw / 10,240 gzip bytes, the FIT path within 327,680 raw / 73,728 gzip bytes and the KMZ path within 57,344 raw / 24,576 gzip bytes
- **AND** a mixed FIT and KMZ upload stays within 368,640 raw / 86,016 gzip bytes for the parser dependency union

### Requirement: Frontend loading time non-regression
Under matched controlled conditions, candidate medians and repeatable tails SHALL stay within bounded increases over the current baseline. Existing home and carriage budgets continue to apply in their original profiles.

#### Scenario: Required loading scenarios are measured
- **WHEN** final refactor acceptance runs
- **THEN** at least five samples per baseline and candidate scenario cover home LCP, archive readiness, covered-article readability/handoff, photography and Lab control readiness, and owner login/editor/photography readiness on desktop and mobile
- **AND** each scenario includes cold entry and same-context warm reload after frontend readiness and the frontend quiet boundary
- **AND** the same markers and workload define readiness on both builds
- **AND** median readiness stays within 1,500 ms warm, 4,000 ms for a cold covered article, 3,500 ms for mobile cold home and 3,000 ms for other cold cases

#### Scenario: Timing increases or appears noisy
- **WHEN** a median increases or a tail/CLS deterioration is observed
- **THEN** a predeclared matched repeat procedure preserves all attempts and checks reproducibility before acceptance
- **AND** a repeatable increase beyond the declared range or unresolved comparison prevents acceptance; all attempts count
- **AND** the allowed increase is the greater of 50 ms or 5% for medians and the greater of 100 ms or 10% for the paired per-round maxima
- **AND** relative CLS increases over 0.01 trigger repeats and existing absolute CLS budgets remain

### Requirement: Frontend transfer and dependency isolation non-regression
For identical content and actions, candidate cold and warm complete frontend dependency response-body bytes SHALL stay within 1,024 bytes above each matched baseline sample at the frontend quiet boundary. Background original-media completion SHALL NOT be required. Owner-code isolation, intent-gated experiments, responsive images and deferred decorative loading SHALL remain intact.

#### Scenario: Readiness timestamps capture different partial transfers
- **WHEN** baseline and candidate reach readiness with different fractions of HTML, JavaScript, CSS, JSON/API or font responses received
- **THEN** criticalBytes remains diagnostic only; strict transfer comparison uses complete response bodies at the frontend quiet boundary
- **AND** partial received progress is not reported as package growth or savings

#### Scenario: A visitor opens an ordinary page
- **WHEN** home, archive, article, photography, Lab, about or guestbook loads without experimental entry intent
- **THEN** owner workspace implementation and unrelated experiment code, data and artwork remain outside that page's requested dependency set
- **AND** unchanged presentation does not introduce duplicate image/preload transfers or earlier original-photo loading

#### Scenario: Transfer budgets are compared
- **WHEN** matched cold and warm scenarios complete
- **THEN** actual compressed frontend response bodies, cache reuse and failed frontend requests are recorded at equivalent boundaries
- **AND** complete frontend transfer and emitted raw/gzip size gates each pass independently; partial bytes received at readiness cannot compensate for either gate

### Requirement: Complete-content performance acceptance
Performance acceptance SHALL require unchanged public content and successful expected rendering, image decoding and interaction readiness. Missing content, hidden layout regressions, dropped features or blocked required resources MUST NOT count as performance improvements.

#### Scenario: A candidate appears faster because content is absent
- **WHEN** expected article bodies, images, map pins, visible scene objects or usable controls are missing, fail decoding, or are displaced by a layout regression
- **THEN** the affected performance sample and candidate fail acceptance regardless of reported speed or size

#### Scenario: Results are delivered
- **WHEN** refactor completion is reported
- **THEN** the report includes per-scenario baseline/candidate sizes, transfer totals, individual timings, medians, tails, CLS, content checks and every failed or incomplete attempt
- **AND** public-network observations remain separate from controlled causal comparisons and no production activation is implied

### Requirement: Concurrent local publication log persistence
The publication service SHALL serialize state persistence when concurrent build-output callbacks occur, retaining atomic state-file replacement and the existing success/failure/rollback contract.

#### Scenario: Concurrent build output
- **WHEN** one publication build emits multiple log callbacks concurrently
- **THEN** persistence completes without temporary-file rename collisions and the terminal persisted state identifies the verified release

### Requirement: Frontend-focused loading collection
Loading acceptance SHALL measure frontend UI startup and JavaScript/CSS size, without waiting for offscreen original media. Home LCP and article first-screen images SHALL decode; other image completeness SHALL retain separate functional evidence.

#### Scenario: An article has large original photography
- **WHEN** the article body and controls are ready while original photos continue downloading
- **THEN** readiness timestamps are recorded under the matched controlled profile
- **AND** collection waits for frontend dependencies to finish and become quiet, without waiting for background original-media completion
- **AND** media observed bytes are reported separately and are not used to claim frontend bundle savings

#### Scenario: Representative frontend entry points
- **WHEN** frontend loading acceptance runs
- **THEN** home, archive, one covered article, photography, Lab, owner login, editor and photography cover the changed frontend module families with paired desktop/mobile cold/warm samples
- **AND** unchanged experiments and duplicate article instances use retained functional/isolation evidence instead of repeated media loading benchmarks
