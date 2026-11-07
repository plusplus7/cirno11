# Spec Delta

## ADDED Requirements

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
