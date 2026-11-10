# train-carriage-experience Specification

## Purpose
Provide an optional fixed-view train-carriage experience for discovering the owner's published writing, photographs, games, and travel through directly accessible objects, while preserving the existing archive as the canonical content source.

## Requirements

### Requirement: Direct scene containers
The experiment SHALL show a fixed-view carriage with individual content-curated objects and photographs as primary discovery, replacing the four category hotspots. Physical album, console, wall-atlas and return controls SHALL remain accessible. Older articles SHALL remain reachable through lower collections and all photos through the album. Activation SHALL open matching content or workspaces without walking, driving or unlocking. The scene MUST NOT contain an attic archive.

#### Scenario: Visitor opens a container
- **WHEN** a visitor activates a content object, photograph, lower collection, album, console or wall atlas
- **THEN** the matching content view opens directly with a visible close action
- **AND** the visitor can return to the scene without reloading the site

#### Scenario: Visitor uses a keyboard
- **WHEN** a visitor navigates the scene controls with a keyboard
- **THEN** each object or destination control has an accessible name and visible focus and can be activated without mouse movement

### Requirement: Layered carriage motion
The scene SHALL combine a static interior with localized looping animation such as scenery outside the window. The interior MAY sway subtly horizontally and vertically. Interactive objects and their hit areas MUST remain aligned during motion. Content reading views SHALL remain visually stable.

#### Scenario: Visitor watches the carriage
- **WHEN** normal motion is enabled and the scene is visible
- **THEN** scenery loops without a conspicuous restart and interior motion remains subtle
- **AND** labels and container controls remain legible and clickable

#### Scenario: Visitor requests reduced motion
- **WHEN** reduced motion is requested
- **THEN** sway and decorative looping movement stop while all content remains accessible

#### Scenario: Visitor reads content or leaves the tab
- **WHEN** a content view is open or the document is hidden
- **THEN** decorative scene animation pauses without resetting the selected content

### Requirement: Bookshelf reading
The bookshelf SHALL arrange all published articles with newer entries above older entries, placing old articles on the lowest shelves. Its expanded view SHALL show stacked books with readable article titles on their spines on the left and the selected article body on the right. Existing Markdown content SHALL be reused.

#### Scenario: Visitor opens the bookshelf
- **WHEN** the bookshelf opens with no prior article selection
- **THEN** book titles are available on the left and the newest published article is displayed on the right without another navigation step

#### Scenario: Visitor reads an old article
- **WHEN** a visitor selects a book from a lower shelf
- **THEN** the existing matching article loads in the reading area with its title and metadata
- **AND** a link to its canonical blog page is available

#### Scenario: Article loading fails
- **WHEN** the selected article payload cannot load
- **THEN** the reading area offers retry and the canonical article link while keeping the book list usable

### Requirement: Photo wall spread
The expanded photo wall SHALL spread out all published photo thumbnails with existing location and date labels. Activating a photograph SHALL enlarge it using its existing original-image reference. The view SHALL support scrolling for larger collections without hiding photos behind additional collection selection.

#### Scenario: Visitor opens photography
- **WHEN** the photo wall opens
- **THEN** all published photos are represented with their available dates and locations
- **AND** missing location information is not invented

#### Scenario: Visitor enlarges a photograph
- **WHEN** a visitor activates a photo in the spread
- **THEN** the photo opens enlarged and can be closed to the same position in the spread

### Requirement: Cartridge item selection
The console view SHALL display configured public game and Lab items as scattered cartridges with readable titles. Activating a cartridge SHALL open its existing page, internal route, or external destination according to the item's configuration, without generating another description or requiring a cartridge-insertion animation.

#### Scenario: Visitor selects an item
- **WHEN** a visitor activates a cartridge
- **THEN** its configured destination opens directly
- **AND** disabled items are excluded

### Requirement: Mercator travel aggregation
Activating the wall atlas SHALL directly unfold a standard Mercator world map with selectable points referencing published articles or photos, alongside the explicit trip records defined below. Each content target SHALL retain its existing title and content. The map SHALL provide another aggregation of existing content without creating travel narratives, rewritten articles, or duplicate photo records.

#### Scenario: Visitor selects an article point
- **WHEN** a visitor activates a map point referencing a published article
- **THEN** that existing article opens for reading with its canonical link available

#### Scenario: Visitor selects a photo point
- **WHEN** a visitor activates a map point referencing a published photograph
- **THEN** that existing photograph opens enlarged with its available location and date

#### Scenario: Several targets share a location
- **WHEN** a visitor activates a point representing multiple existing targets
- **THEN** the point offers their existing titles or thumbnails for selection without creating a new destination page

### Requirement: Published reference integrity
All experiment containers and geographic references MUST resolve only to existing published articles, published photos, or enabled Lab items. A reference to unavailable content SHALL be omitted from public output. Content without verified placement metadata SHALL remain accessible through its ordinary container without an invented map location.

#### Scenario: Target is unpublished or removed
- **WHEN** public experiment data is generated after a referenced target is unpublished or removed
- **THEN** the target is absent from the public experiment and no private body or original reference is exposed

### Requirement: Empty and failed container recovery
Each container SHALL present a readable empty or recoverable error state when its content is unavailable and retain a route back to the scene and existing blog.

#### Scenario: No travel placements exist
- **WHEN** the wall atlas opens without valid published content placements or published trip records
- **THEN** the map reports that no locations have been placed and provides access to the existing blog

### Requirement: Mobile guidance
Detected mobile visitors opening the experiment SHALL receive a small dismissible notice explaining its desktop focus and linking to the existing `/blog` page. The system MUST NOT automatically redirect them or require a dedicated mobile carriage layout in this version.

#### Scenario: Mobile visitor opens the experiment
- **WHEN** mobile access is detected on the experimental route
- **THEN** a readable notice and an actionable existing-blog link appear before heavyweight scene assets are loaded
- **AND** dismissing the notice permits continuing to the desktop experiment

### Requirement: Optional experiment loading
The scene's scripts, data and media SHALL remain isolated from ordinary page loading. They MAY load on actual entry or bounded deliberate-intent prefetch with mobile-guidance, data-saving and slow-network guards. Entrance visibility alone MUST NOT trigger room loading. Existing blog routes SHALL remain usable independently, and scene asset failure SHALL leave a readable return link.

#### Scenario: Visitor uses the ordinary blog
- **WHEN** a visitor opens an existing home, archive, article, photography, or Lab page without deliberate carriage entry intent
- **THEN** carriage scene assets are not requested merely because an experiment entry exists

#### Scenario: Visitor deliberately prepares to enter
- **WHEN** an eligible visitor hovers the entrance for at least 150ms or keyboard-focuses it
- **THEN** bounded opening-resource prefetch may begin and is reused on entry without duplicate transfers
- **AND** only entry/scene code and opening artwork may be prefetched, excluding later decoration and the full room collection
- **AND** failure of speculative loading preserves ordinary entry and recovery

#### Scenario: Speculation is inappropriate
- **WHEN** the visitor is subject to mobile guidance, data saving or known slow-2g/2g connectivity
- **THEN** speculative room loading is skipped while the entrance and normal entry remain usable

#### Scenario: Scene artwork fails
- **WHEN** carriage artwork cannot load
- **THEN** labeled content controls or existing-blog links remain available

### Requirement: Authoritative red-wolf identity and compartment viewpoint
The carriage SHALL portray the owner's red-wolf character using the supplied visual turnaround and written character specification. The scene SHALL use an oblique side-window compartment viewpoint as if the visitor sits across a table from the character, with a larger landscape window rather than a flat front-facing room wall.

#### Scenario: Visitor opens the revised scene
- **WHEN** a visitor opens the carriage
- **THEN** the red-wolf character retains the reference markings, face, colors, and clothing, sits upright looking out the window, and wears a plain unprinted red bib according to the latest owner instruction
- **AND** the scene presents the opposite-seat perspective, large side window, individually aligned content-curated objects, and wall atlas, with older content reachable through lower collections

### Requirement: Lossless article media in previews
A public-snapshot preview SHALL retain each published article's existing HTML, inline image count, media source URLs, links, and captions. It MUST NOT substitute a text-only reconstruction for the original article.

#### Scenario: Visitor opens an image-bearing article
- **WHEN** an existing article containing photographs is opened in the bookshelf or its canonical page
- **THEN** the article retains the same inline images and source URLs as the original public payload
- **AND** browser acceptance exercises actual image-bearing content in addition to synthetic interaction fixtures

### Requirement: Subtle character life and rail-joint motion
The upright, window-facing red-wolf character SHALL have an occasional natural blink, slight movement of the head tufts, and a relaxed gentle smile. The plain red bib and approved composition SHALL remain unchanged. The carriage SHALL have short, low-amplitude, regularly spaced jolts resembling wheels crossing rail joints rather than continuous strong shaking.

#### Scenario: Visitor observes the idle carriage
- **WHEN** the scene is visible with normal motion enabled
- **THEN** the character occasionally blinks and the head tufts move subtly without moving the whole head or changing the gaze
- **AND** the interior and aligned controls receive a brief rail-joint jolt at regular intervals with calm gaps between events

#### Scenario: Visitor reads or requests less motion
- **WHEN** a workspace is open, the document is hidden, or reduced motion is requested
- **THEN** the decorative blink, tuft movement and rail-joint jolt stop, reading stays stable, and reduced-motion mode shows the normal open-eyed character

### Requirement: Contextual names without persistent outlines
The current scene SHALL omit the rejected persistent white object contours. Visible text labels SHALL appear on hover or keyboard focus while accessible names remain available at all times. If artwork fails, readable labels SHALL remain visible without hover. A future content-curated scene may show object-fitted white contours only on hover/focus, derived from the rendered object alpha or a verified mask rather than guessed geometry.

#### Scenario: Visitor finds an interactive object
- **WHEN** the scene is idle without an active hotspot
- **THEN** the illustration has no permanent white contours or name tags
- **AND** hovering or keyboard-focusing a hotspot reveals its name and permits direct activation

### Requirement: Varied passing scenery
The window SHALL cycle through recognizably different lake, snowy mountain and ocean-coast landscapes, with a foreground telegraph pole passing faster than the distant scenery. These layers SHALL remain clipped behind the interior, decorative, and independently lazy-loaded with the experiment.

#### Scenario: Visitor watches the scenery cycle
- **WHEN** the idle scene advances through its cycle
- **THEN** lake, snow and ocean appear with gradual transitions and continuous coverage, with passing poles confined to the window

#### Scenario: Decorative scenery is stopped
- **WHEN** reading is open or the document is hidden
- **THEN** scenery movement, transitions and poles pause
- **AND** reduced-motion mode shows one still landscape without passing poles

### Requirement: Reusable content-driven carriage skill
A reusable owner-invoked skill SHALL describe how to refresh the carriage from all current published article bodies and actual photographs, with content-derived object interpretations, explicit stable references, freshness/change tracking, preserved real photo pixels and verified per-object hotspots. Creating the skill does not itself claim that a first curated scene has been generated or integrated.

#### Scenario: Content is refreshed through the skill
- **WHEN** the owner invokes the skill after adding or editing content
- **THEN** its contract places the newest article and photo on the table, the next three articles on visible shelves and the next ten photos directly on the wall, with older content reachable through lower collections
- **AND** every content item remains accounted for, using hover/focus-only contours and labels on meaningful related objects
- **AND** existing article/photo viewers are reused without rewriting source content

### Requirement: Content-curated scene runtime
The carriage SHALL render a versioned scene manifest of content-linked objects with stable references, placement tiers, normalized transforms, compiled artwork keys and accessible names. Objects SHALL replace the four category hotspots as primary discovery, while older content remains reachable in lower collections.

#### Scenario: Visitor explores a freshly curated carriage
- **WHEN** the current curated scene loads
- **THEN** the newest post/photo appear individually on the table, the next three posts appear as shelf objects, and the next ten actual photos are directly visible on the wall
- **AND** meaningful objects expose only hover/focus contours and text, open their exact existing target, and preserve keyboard/Escape/focus recovery
- **AND** outlines follow the rendered object's alpha or verified mask, with art and hit regions sharing coordinates

#### Scenario: Scene data or references are unavailable
- **WHEN** a scene request fails or a configured target is no longer public
- **THEN** the visitor retains a readable recovery/blog route and no private or removed target is exposed
- **AND** invalid geometry/duplicate IDs/unsafe artwork references fail validation rather than becoming actionable links

### Requirement: Auditable full-content refresh
The accepted run SHALL record a fresh authoritative public snapshot, full article-body reading and actual photo inspection, per-item grounding/coverage, media fingerprints and whether an inventory baseline exists. The run SHALL preserve original article HTML/media, actual photo pixels, owner character identity, existing scenic/character motion and access to Lab/map destinations.

#### Scenario: Initial run has no prior accepted inventory
- **WHEN** curation is performed for the first time
- **THEN** all published items are inventoried without inventing an edit timestamp or claiming all old content is newly updated
- **AND** the new accepted inventory is written only after runtime/content/visual verification succeeds

### Requirement: Wall travel map and independent trip records
The carriage SHALL show a world map on the wall with visible red visited-location pins. The map SHALL include published content-linked placements and explicitly published owner-authored JSON trip records, even when a trip has no article or photograph. Manual records SHALL remain distinct from generated narrative content.

#### Scenario: Owner records a trip without content
- **WHEN** the owner adds a valid published trip with title, coordinates and optional date/targets to the trip JSON
- **THEN** a red pin appears on the wall and expanded map after rebuild
- **AND** selecting it shows the trip title/date without inventing article/photo targets

#### Scenario: Invalid or private trips exist
- **WHEN** trip data is built
- **THEN** malformed IDs, coordinates, dates or targets fail validation, unpublished trips are omitted, and removed/private content references are filtered without deleting an otherwise valid published trip

### Requirement: Foreground upper-body character and informal photo wall
The red wolf SHALL sit nearer the table, with only the upper body visible, leaving clear background space for both wall map and photo display. The latest real photographs SHALL have an intentionally irregular arrangement with varied positions/tilts and no aligned repeated rows. Existing identity, relaxed smile, window gaze, content allocation and direct interaction SHALL remain intact.

#### Scenario: Visitor sees the revised carriage
- **WHEN** the scene loads
- **THEN** the wolf's lower body is hidden by the table, both wall displays remain visible, and all ten real wall photos can be identified and activated without obscuring the map or character

### Requirement: Natural seated height from owner reference
The close upper-body wolf SHALL sit at a natural passenger height relative to the table and window, matching the supplied reference posture. The head SHALL be visibly above the tabletop with complete shoulders/upper torso, rather than appearing sunk low behind the table. The map, photography and original identity SHALL remain clear.

#### Scenario: Visitor sees the adjusted seat
- **WHEN** the revised scene is displayed
- **THEN** the character's head and eye line sit near the window-side passenger reference height, with a natural upright torso and lower body hidden
- **AND** eye/tuft animation masks remain registered after repositioning

### Requirement: Full-viewport carriage app
The successful carriage scene SHALL occupy a fixed viewport with no document scrolling or surrounding page navigation/header/footer. It SHALL preserve the complete scene geometry at different aspect ratios. Reading/photo/map/game workspaces SHALL scroll internally within the app. A physical scene object SHALL return directly to `/` (the blog homepage); loading/error/mobile guidance SHALL retain a readable fallback exit.

#### Scenario: Visitor opens or resizes the scene
- **WHEN** the viewport changes size
- **THEN** the scene remains fully visible without document horizontal/vertical scrolling or cropped interactive objects
- **AND** a keyboard/pointer-accessible return object navigates to the blog

### Requirement: Period atlas appearance and physical tabletop grounding
The wall and expanded maps SHALL use an early-to-mid twentieth-century atlas appearance with aged paper, subdued printing, fine geographic grid and period typography while retaining real coordinate geometry and dynamic pins. Tabletop objects SHALL use coherent foreshortening, light direction and contact/cast shadows so they read as resting on the table. Their hit regions and hover contours SHALL share the same transform.

#### Scenario: Visitor inspects the scene
- **WHEN** the scene is idle or an object is focused
- **THEN** maps visually belong to the warm illustrated carriage, tabletop items appear grounded, and focus/hover does not lift the artwork away from its physical position

### Requirement: Seam-free landscape and railway-scale poles
Window motion SHALL avoid mirrored/repeated seams or abrupt reset jumps. Substantial trackside masts SHALL cross the foreground, with visible shaft, crossarms and insulators, while respecting existing motion pauses.

#### Scenario: Landscape moves through its full period
- **WHEN** scenery is inspected at multiple phases including turnaround
- **THEN** no duplicated mirrored joins or uncovered window edges appear, and poles read as near railway infrastructure

### Requirement: Owner travel-map management
The authenticated admin SHALL allow creating/editing/deleting content-linked placements and explicit visits, editing coordinates, selecting multiple existing article/photo targets, and managing visit date/publication. Saved source SHALL persist across reload/restart and be consumed by both build paths. Publication SHALL use existing publish workflow.

#### Scenario: Owner saves and publishes a map edit
- **WHEN** a valid location is saved with the current revision and later published
- **THEN** the build uses the new coordinates/references; unpublished visits and unavailable targets remain absent from public output
- **AND** targetless published visits remain visible

#### Scenario: Unauthorized, invalid or stale write
- **WHEN** a request lacks authentication/CSRF, contains invalid map data, or has a stale revision
- **THEN** it fails without replacing the saved map and the editor exposes a recovery message
