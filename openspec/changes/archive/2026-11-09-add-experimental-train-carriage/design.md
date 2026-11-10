# Design

## Context

See proposal.md for motivation. The site already uses React/Rsbuild, build-generated public metadata, separately fetched article payloads, and canonical Markdown article pages. Photos have IDs, dates, location text, thumbnails, and original references, but no coordinates. Lab entries support page, internal, and external destinations. The existing public renderer treats `/lab/:id` as a Markdown Lab page, so the new static route must be explicitly reserved before that matcher.

The user selected a carriage, a static interior with local animation and subtle sway, four content containers, existing-content travel aggregation, and a mobile notice rather than a mobile redesign. Article experiment embedding remains a separate future change.

## Goals / Non-Goals

**Goals:**
- Keep discovery to direct object activation and content selection.
- Make scene motion and artwork independent from readable content and reliable controls.
- Reuse current published data, payloads, media handling, and destination semantics.
- Bound maintenance to scene assets and small curated geographic references.

**Non-Goals:**
- Replacing the homepage or migrating to Astro/MDX.
- Walkable 3D, avatar controls, physics, unlocks, an attic, background audio, or forced cinematic transitions.
- New travel narratives, AI-generated content at runtime, automatic geocoding, or a new editorial CMS.
- Mobile-specific room composition or production deployment during implementation.

## Decisions

### 1. Isolated experimental route and lightweight entry links

Use `/lab/carriage` as an explicitly reserved route, served with its own static route document and asynchronous React module. Exclude the standard archive sidebar from the scene and keep an unobtrusive experiment label and existing-blog link. Add a lightweight home entry and a Lab entry without shipping scene assets to their initial render. Detect any existing Lab ID collision before implementation and resolve it without overwriting owner content.

Alternative: replacing `/` would make an experiment the default path and disrupt existing reading. A standalone second application would duplicate content loading and navigation integration.

### 2. Fixed artboard with separately animated layers

Produce a static oblique train-compartment illustration from the visitor's seat opposite the red-wolf character, across a foreground table. A large side window occupies the left/main landscape area; the scene must have visible depth and perspective rather than facing a flat wall. The four containers remain separated and directly clickable, with new hotspot geometry fitted to the revised artwork.

Identity authority is the supplied `~/OneDrive/Furry/ai稿子/GPT.png` turnaround plus `~/OneDrive/Furry/设定书/加七设定-中文.pdf`. The species is red wolf. Preserve fur #FFBA84; cream #FFF8DC muzzle/inner ears/tail underside; white eyebrows; red #F70408 irises around black pupils; two small fangs; two unequal curved head tufts with cream tips; cream forearm markings; plain red-orange #F75C2F triangular bib without any emblem, lettering, star, or pattern (the latest owner instruction overrides the original PDF scarf decoration). The reference outfit uses a white shirt, short brown cape, and denim shorts. Do not use the earlier fox description as an identity source. Render UI text in HTML, not into the artwork. Keep scenic animation behind a transparent window cutout.

Move the interior and its hotspot layer in the same transformed parent, using a small translation on both axes (initial target at most about 2px); keep overscan around layer edges so no gaps appear. The content workspace and top-level navigation do not sway. Use one logical artboard transform for artwork and hit targets so resizing cannot shift their alignment. Real buttons/links carry labels, focus states, and generous hit areas, with names revealed on hover or keyboard focus. Do not restore the rejected permanent contours; future content-curated object contours are hover/focus-only and must match the actual object.

Pause decorative animation while reading, when the document is hidden, and under reduced-motion preferences. Motion is atmospheric and never gates entry. Alternative: a full-room generated video can deform fixed objects and cannot reliably share click geometry; full 3D adds navigation and asset cost without serving this interaction.

### 3. One scene, specialized content workspaces

Keep mutually exclusive scene/bookshelf/photos/games/map states, with a photo-enlargement layer and a reusable article reader. Closing a workspace returns to the scene; closing an enlarged photo restores the originating wall or map position. Escape closes the topmost view and focus returns to the activating control. Local selections and scroll positions survive closing the photo viewer or returning to a container during the same visit.

- **Bookshelf:** vertical scrolling of horizontally legible stacked book spines on the left, latest articles on upper shelves and oldest at the bottom; initialize the right reader with the newest article. Load the existing per-article payload on selection, handle stale responses and failures, and expose its canonical URL. Reuse article markup/reading helpers where practical without mounting a second global article controller.
- **Photos:** spread all published thumbnails over a scrollable surface with non-overlapping captions for location and date. Lazy-load thumbnails and request the existing original only when enlarged, retaining current Azure/local fallback behavior. Do not invent missing labels.
- **Games:** scatter bounded, slightly rotated cartridge visuals, but keep titles and activation areas unobscured. Resolve existing enabled Lab items to their current page/internal/external destinations. The owner can include existing records for favorite games; do not create a parallel game database or automatic recommendations.
- **Map:** globe activation directly reveals a north-up Mercator world map. A point opens the shared article reader or photo viewer; collocated targets use a compact title/thumbnail chooser. Back returns to the map with its position retained.

Alternative: a universal card grid loses the requested differences between the four objects; nested modals/category pages add unnecessary steps.

### 4. Geography as references, not content

Introduce a small repository-managed experiment configuration containing stable placement IDs, longitude/latitude, and typed references (`post` with slug or `photo` with ID). Derive titles, dates, captions, links, and media from the existing public records. A place can group several targets. No copied article body, photo record, or generated place narrative belongs in this configuration.

Validate shape, finite coordinate ranges, duplicate IDs, and reference type during generation. Malformed configuration fails validation with a useful path; well-formed references to removed/unpublished targets are omitted, with a diagnostic that does not expose private content. Unmapped content remains in its normal container. Seed only manually verified placements; location text alone must not be treated as exact coordinates.

Render an ordinary Mercator basemap, preferably a bundled, appropriately licensed vector asset with SVG/HTML markers. Use the same geographic projection for markers and base geometry. Bound the map short of the poles, handle longitude wrapping and overlapping markers, and verify known landmark placements. Choose a documented crop near 85 degrees north/south, without presenting pole positions as finite Mercator coordinates. A third-party live tile service or runtime geocoder is unnecessary for this initial world overview. Zoom/pan can be added if required for clear point selection; they are not a prerequisite to opening a target.

### 5. Mobile notice before heavyweight scene load

Use a small route-level mobile detector: mobile user-agent indication with a narrow/coarse-pointer fallback, restricted to the experimental route. Show a lightweight dismissible notice: desktop-focused experiment, “前往旧博客” linking to `/blog`, and an explicit continuation action. Do not automatically redirect. Only load the scene after a detected mobile visitor elects to continue; that view retains the desktop artboard without a dedicated mobile rearrangement. Ensure the notice itself works at phone widths. Keep detection isolated and testable because tablets, touch laptops, and desktop browser emulation are ambiguous.

### 6. Publishing and failure isolation

Resolve experiment references at build time from the same published dataset, and load experiment-only configuration/media on entry. Route generation must emit `/lab/carriage/index.html`; normal article canonical routes remain authoritative. A scene-loading failure exposes the ordinary blog and container destinations. Normal publishing continues to use immutable verified releases; adding the feature does not require production process changes.

## Risks / Trade-offs

- Artwork hides useful contents → Keep four permanent labels, recognizable objects, immediate content views, and an existing-blog link.
- Motion blurs reading or misaligns controls → Shared transform for art/hotspots; stable workspaces; tiny bounded sway; pause/reduced-motion support.
- Dense book/photo/cartridge surfaces become unreadable → Scrollable views, legible horizontal titles, bounded overlap, and real keyboard controls.
- Placements become stale or inaccurate → Typed reference resolution and manually verified coordinates; exclude unavailable targets.
- Long article/image payloads affect the scene → Reuse independently fetched article payloads and lazy thumbnails/originals; avoid loading all bodies upfront.
- Asset size affects existing routes → Asynchronous scene module, route-only media loading, and checks against the existing public bundle budget.
- Mobile classification is imperfect → Dismissible guidance and an ordinary link, never a forced redirect.

## Migration Plan

1. Add validated optional experiment metadata, scene assets, and route integration without changing owner content identities.
2. Verify the experiment in a local/static preview and regress existing public routes; use the current release verifier.
3. Document preview evidence and any remaining visual limitations. Production deployment is a separate explicitly authorized SRE task.
4. The feature can be withdrawn by removing its entry links and route; original articles, photos, and Lab data require no rollback migration.

## Open Questions

- Final carriage composition, window scenery, and art treatment can be selected during visual iteration within the approved fixed-view/layered design.
- Initial geographic placements and the preferred ordering of game cartridges can be curated from existing content during implementation; no location is inferred without verification.


### Revision: lossless public-snapshot preview

The first preview incorrectly converted published HTML to plain Markdown text and dropped all inline images. Retire that conversion. Add a development-only public-snapshot build path that validates a public manifest and matching article payloads, copies their HTML and references without rewriting them, reuses public search/feed metadata, and builds the current UI against that snapshot. Do not change production content storage or invent source Markdown. Snapshot downloads are read-only, excluded from git, and never trigger a publish. Restore the tracked generated manifest after building. Normal `build:static` continues to use the configured content store. Browser acceptance must include an unmocked image-bearing article and compare image counts and source URLs with its saved original payload; synthetic race/retry bodies alone are insufficient evidence of content fidelity.

Latest pose override: the red wolf sits upright with both legs down and hands naturally in the lap, calmly looking out the large side window. No chin-resting hand, raised knee, camera-facing gaze, or playful grin.


### Revision: character life and rail joints

Retain the approved upright opposite-seat red-wolf composition and plain bib, but soften the face to a small relaxed smile with a calm brow while looking out the window. Add an image-derived closed-eye local overlay for short natural blinks; keep the rest of the illustration untouched. Use a small feathered raster patch for the two head tufts, with sub-degree movement about their root rather than moving the whole head. Both overlays are decorative, pointer-transparent, and share the scene coordinate system.

Nest a distinct rail-joint motion layer inside the existing slow sway. It moves the art, character overlays, and hotspot controls together with a brief approximately 300–350ms damped vertical jolt every 6–8 seconds, with long still intervals; do not shake the content workspace or browser shell. The pre-existing hover pause for slow sway must not suppress the new rail cadence whenever a pointer rests over the entire artwork. Paused/hidden/reduced-motion states govern every decorative layer; reduced motion forces the normal open-eye state. Validate sampled animation frames, rail idle intervals and repeat timing, hotspot alignment, paused states, and image-content regression in a browser.


### Revision: object outlines and varied passing scenery

The following permanent-contour decision is superseded by the later “withdraw fixed contours” revision; scenery decisions remain current.

Keep four real accessible hotspot buttons and their shared ride coordinates. Add thin white SVG contour paths fitted to the bookshelf, photo board, console/cartridges and globe; these are continuously visible and pointer-transparent. Hide visible name tags until hover or keyboard focus, retaining accessible names. If interior artwork fails, show the text labels continuously for recovery.

Retain the existing lake image, adding separately bundled painterly snow-valley and ocean-coast images. Superseded by §14: a single oversized unmirrored panorama contains the three registered scenic layers; slow opacity transitions cycle through lake, snow and sea while it pans back and forth. Keep an opaque lake base under transitions. Overlay a faster passing telegraph pole inside the same clipped window, beneath the opaque interior. All scene-cycle and pole animations follow existing reading/hidden pause rules; reduced motion displays a single still lake and omits poles. No runtime AI or remote scenery loading.

Map mapping remains explicit `config/carriage-placements.json` longitude/latitude plus typed post-slug/photo-ID references, resolved at build time. The original manual-only boundary is superseded by §14 owner map management, with one persisted effective source shared by admin and both builders.


### Revision: withdraw fixed contours and author the curation skill

The owner rejects permanent hand-drawn contours because they do not register with the illustration. Remove the existing four contour SVGs; retain contextual names and direct controls as an interim usable scene. The new deliverable in this iteration is a reusable `refresh-carriage` skill, with its source and product contract stored in the repository and discoverable through the local skills directory.

The skill defines content-driven scene regeneration rather than four category portals: read every current published article and inspect actual photo assets, track inventory/content hashes, derive meaningful physical objects, and place recent individual content prominently. Default allocation is newest 1 article + 1 photo on the table, next 3 articles on shelves, next 10 actual photos visible on the wall, and older references in lower collections. Publication date determines recency because existing types have no updatedAt; full-content hashes detect edits independently. This interpretation is recorded as a revisable default.

Deliver object assets/masks and explicit references together; derive hover/focus contours from actual object alpha or a verified segmentation mask. Real photographs are overlaid from their actual pixels, not hallucinated by the image model. Keep article/photo rendering lossless, preserve owner character and scene motion, and integrate the future scene manifest/runtime only when the skill is executed. Do not claim that writing the skill has already replaced the current hardcoded scene.


### First execution: manifest and layered object rendering

Use `config/carriage-scene.json` with version 1, canvas dimensions, source revision and objects. Objects have an ID, accessible label, content evidence, tier (`table`, `shelf`, `wall`, `archive`, `keepsake`), normalized x/y/width/height and rotation, and an action: one post/photo target, a typed collection of explicit targets, or retained map/games action. Asset keys refer to a compiled local sprite catalogue; photo objects render actual public thumbnail/original pixels within controlled paper/frame layers. Do not accept arbitrary URLs/HTML as sprite assets. Build resolution validates geometry/IDs/action shapes and filters unavailable content references, emitting experiment-only `/data/carriage-scene.json`. Ordinary routes never fetch it.

The scene module loads the manifest with retry and renders independent object controls inside the shared sway/ride parent. Photo and recent article objects directly open existing viewers; archive collections open the corresponding filtered existing lists. Real transparent sprite alpha drives hover contours and pointer shape via a derived SVG alpha contour; rectangular paper/book surfaces use the same rendered paper silhouette. Focus remains a real accessible control. Retain Lab/map as secondary meaningful scene keepsakes and/or compact text links; no fixed four large hotspot overlay remains.

This first run uses a new dated public snapshot because local GitHub credentials are absent and local content is incomplete. Record manifest source hash and fetch time, read all 36 full public bodies, inspect all 11 actual photos, and preserve original payload bytes. No accepted inventory exists; inventory status is initial. Curation/asset generation and runtime integration are validated together before accepting the manifest and inventory.


### Review correction: publication privacy and collection state

Curator evidence belongs only in the local/source curation records. Public scene resolution strips it entirely, including for partially surviving collections. Public photo display copies are generated from the resolved current-public photo targets only, served under content-hashed `/generated/carriage/photos/` paths; each build cleans that generated directory. Do not statically import all prior-run copied photos into scene JavaScript. The runtime accepts only this validated local photoSource shape and otherwise uses the ordinary current photo media fallback.

Keep article selection per collection and for the all-article shortcut, choosing the first article only when the saved selection is absent/unavailable. Add privacy pruning and select-close-reopen regression evidence before accepting this run.


### Revision: closer character, wall map and independent travel records

Edit the static interior to move the wolf closer to the table and lower in the composition, showing head/shoulders/upper torso only with lower body behind the table. Preserve red-wolf markings, gentle smile, plain bib, side-window gaze and atmosphere. Create clear upper background space for a wall map and a separate cork/photo wall. Regenerate a registered closed-eye frame and recalibrate local eye/tuft masks when their position changes; do not leave old masks floating at the prior head location.

Render a real bundled Mercator basemap and dynamic red pins as a scene layer in the same ride coordinates. Activating the wall map opens the existing full map, which retains direct article/photo target behavior. Add `config/carriage-trips.json` for independently recorded visits: stable id, title, coordinates, optional ISO date and optional existing targets; only `published:true` records enter public output. Empty targets are valid and show title/date only. No active fabricated trip is seeded. Resolve/validate trips at build time alongside existing placements, preserve visit metadata when grouping nearby points, and expose the same points on wall and full map. Data-only failures retain scene/blog recovery and map retry.

Use explicit hand-curated irregular photo positions/rotations in the scene manifest, varying vertical/horizontal offsets and grouping without repeated aligned rows. Keep all ten existing photo targets and all-content/older-photo access. Update the refresh skill and authoritative character/product/QA resources so future regeneration preserves the wall map, manual trip file and close upper-body framing.


### Revision: natural seat height from supplied image

The earlier instruction placing ear tips around35% of the canvas caused a sunken-looking character. Supersede that placement with the owner's supplied window-seat reference: head/eye line substantially higher, complete shoulders and naturally proportioned upper torso above the tabletop. Preserve the red wolf's relaxed window gaze, plain bib and lower-body occlusion. Recompose just enough to leave both wall displays readable; regenerate registered blink artwork and update local eye/tuft coordinates after visual inspection. The reference supplies posture/seat relationship, not permission to remove the dynamic map, true photographs or content objects.


### Revision: full-viewport app, period atlas and grounded props

Fix the carriage route to the viewport; fit the whole artboard at its authored aspect ratio and use a subdued scene backdrop in remaining space, avoiding cropping meaningful objects. Remove successful-scene page header/intro/footer/shortcut nav. Use an in-scene physical return ticket with a fixed `blog` action, plus meaningful console/photo-album objects to retain game/photo collection access. Errors/loading/mobile guidance keep simple fallback blog links. All workspaces are bounded app layers with internal scroll and a fixed return-to-scene control; ordinary routes must regain normal scrolling after exit.

Add source-validated surface metadata (`surface`, `tiltX`, `skewX`) with finite bounded values. Apply tabletop perspective/skew to the same parent as art, alpha hit path and outline. Render low contact and slightly offset diffuse cast shadows from the actual silhouette, respecting upper-left illumination; shelf/wall items use restrained matching shadows. No hover lift or screen-space sticker shadow unrelated to the object plane.

The atlas uses real Mercator geometry with transparent subdued ink/shoreline, aged paper texture, fine graticule, serif/italic labels and a restrained border/compass. Reuse the style on the expanded map. Do not invent historical borders or bake dynamic travel pins into the bitmap. Typography and texture communicate circa1920–1950 printing rather than a modern flat dashboard. Update refresh-carriage with these layout/material/verification constraints.

## 14. Window and owner map corrections

Mirrored repeated landscape panels create bilateral mountain/cloud seams. Replace them with one oversized unmirrored landscape per scene, slowly panning back and forth with eased turnaround; retain lake/snow/sea opacity transitions and pause/reduced-motion handling. Increase the near railway pole width and use a tapered substantial mast, crossarms, insulators and braces; pass it faster than scenery.

Add a travel-map admin tab with location list and edit form, coordinate inputs, existing post/photo selectors, visibility/date for explicit trips and add/remove operations. Existing placement and trip JSON remain seed sources. A single atomic local owner override (CARRIAGE_MAP_PATH, default config/carriage-map.json) stores both collections, is not publicly served or committed, and is read by both build paths and the owner API. Validate structure before saving; retain structurally valid unavailable references in source, filter them using existing public resolvers at build time. Editor labels unavailable targets so owner can remove them; no article or photo body is duplicated. Saves require current revision to prevent stale overwrites. Save stages a change; existing Publish action updates the public static map. Auth and CSRF use existing router middleware.

## 15. Homepage animated entrance

The current blog remains the main `/` route. Keep the existing homepage window-side red-wolf illustration (`home-window-fox-lap-preview.jpg`) and editorial layout. Wrap its responsive picture in a real anchor to `/lab/carriage`, preserving normal link modifiers. Overlay a small dedicated homepage animation: a single wide landscape clipped to the illustrated window and a registered local closed-eye patch. Only distant scenery pans slowly with eased alternate direction and occasional eye blinks. No telegraph poles, camera/carriage sway, rail jolts, hair movement or full carriage runtime on the home page. Homepage uses optimized independent assets, not an import of the full experimental scene.

Show a discreet warm-paper “点击进入车厢 →” invitation only on pointer hover/keyboard focus; the anchor has an accessible name always. Keep the original responsive picture as still fallback for failed animation assets, reduced motion or offscreen/hidden pause. Preserve all ordinary homepage navigation and phone behavior; mobile notice remains at the carriage destination. CSS motion supplies an animated-picture effect without a heavy GIF/video. Picture uses the same fixed authored aspect ratio in both production and cached-content previews.

## 16. Homepage motion and invitation refinement

A60-second eased half-cycle begins nearly still at homepage scale. Use a24-second half-cycle with a minus6-second starting phase so arrival starts in the visibly moving portion; both ends still decelerate smoothly. At1440px viewport the scenery must travel at least18 rendered pixels over the first2seconds, without moving the interior. Update frame sampling to the new cycle.

Replace the generic dark badge with a restrained old printed ticket/plaque: warm parchment, deep sepia ink, Songti/Mincho-style serif Chinese, generous but readable letter spacing, fine double rules, a small botanical printer ornament and separate serif arrow. Keep exactly the same invitation meaning, hover/focus discovery and accessible link. This is a period-inspired visual language rather than a claim of historical typography accuracy.

## 17. Window edge registration

The approximate original homepage mask covered the chin at1210,362 and rail at1100,536 but excluded actual glass at1222,420. Re-trace the exact original1672x941 window/forehead/muzzle/chin and curved lower frame, preserving opaque foreground pixels and including visible glass. Validate these source landmarks through real SVG hit geometry and inspect enlarged crops at multiple pan phases. Do not conceal the issue with a broad feather that blurs frame/fur or a stationary painted scenery strip.

## 18. Return ticket destination correction

The in-scene “回到博客” ticket uses its existing `blog` action but now navigates to `/`, the principal blog homepage, rather than the `/blog` article listing. Preserve normal route cleanup and homepage scroll. Article canonical links and article-list recovery links keep their content-specific destinations.

## Production preflight — preserve API listener boundary

Production uses nginx as the public ingress and an owner API bound to127.0.0.1:4000. Full backend deployment revealed that the new entrypoint defaulted to all interfaces. Preserve the existing topology by explicitly binding the entrypoint to127.0.0.1. A real child-process boot test verifies the listener address and anonymous session response. No change to nginx, auth or content is needed.
