# Implementation evidence — 2026-11-05

> The initial visual/content acceptance below is historical. Owner review found the preview had dropped inline article images and used the wrong character description/composition. The correction section at the end supersedes those content and artwork claims. Production source content was not changed.

## Delivered behavior

- Optional `/lab/carriage` route, statically reloadable and linked from the original Home and Lab. Ordinary pages keep their current structure and canonical addresses.
- Fixed-view fox carriage with a transparent-window interior, repeating mirrored scenery, shared small two-axis sway for artwork/hotspots, permanent container labels, and motion pause for workspaces, visibility changes, reduced motion, and artboard interaction.
- Newest-to-oldest bookshelf with left-hand readable spines and independently fetched article reader; all old articles remain on lower shelves. Rapid selections cannot overwrite newer selections with stale responses.
- Published photo spread with date/location labels and original-reference enlargement; container scroll position and focus persist on return.
- Cartridge presentation for configured enabled Lab/game items; existing page/internal/external href semantics are retained. Remote artwork failure does not hide item titles or block navigation.
- Natural Earth public-domain Mercator overview, reference-only placements, nearby point grouping, and article/photo activation. Map DOM stays mounted behind the reader to preserve legend position and return focus. No new travel narrative or duplicate photo record.
- Phone notice before scene import/media loading, with old-blog link and explicit continuation. No forced redirect or dedicated mobile scene layout.

## Automated evidence

- Baseline before implementation: **13 files / 87 tests passed**.
- RED: nine new data/projection/mobile/route assertions failed against the missing behavior, then passed after implementation.
- RED: nearby pin-grouping assertion failed, then passed after adding overview grouping. Browser reproduction showed neighboring pin hit areas intercepting one another before grouping.
- RED: build diagnostic assertion failed before adding count-only unavailable-reference diagnostics, then passed.
- RED: browser harness failed before the scene existed. Review regressions separately reproduced lost map-return focus and non-preserved photo-wall scroll before their respective fixes.
- Final `npm run check`: **passed**.
- Final `npm test`: **15 files / 99 tests passed**.
- `npm run build:static`: **passed** with the default local empty content source, verifying empty states.
- `CONTENT_ROOT=output/carriage/content LOCAL_MEDIA_ROOT=output/carriage/media npm run build:static`: **passed** with the disposable populated preview fixture.
- Existing `verifyRelease('./dist')`: **passed** for empty and populated builds, including the initial JavaScript and responsive-home-image budgets.
- Populated build initial scripts: **76.1 kB application + 189.1 kB React ≈ 265.2 kB raw**, below 270 kB. Carriage JavaScript (~10.8 kB), CSS (~10.8 kB), interior (~361.5 kB), scenery (~127.0 kB), and basemap (~76.9 kB) are asynchronous/route-local.
- `git diff --check`: passed before handoff.
- OpenSpec strict validation: passed before handoff.

## Browser evidence

`node scripts/qa-carriage.mjs` passed against the development server. The same harness passed against the real static output:

```sh
QA_BASE_URL=http://localhost:4100 QA_SNAPSHOT=dist/data/manifest.json \
  QA_SCREENSHOT_DIR=output/carriage/static-populated node scripts/qa-carriage.mjs
```

Verified in local Chrome:
- Direct experimental route load, four labeled targets, keyboard activation, Escape, and focus restoration.
- Initial newest article, selecting the oldest spine, technical-content containment, failed payload/retry, and a deliberately held stale response arriving after a newer selection.
- Photo enlargement/close and leaving/reopening a scrolled photo wall.
- Cartridge title visibility and configured destinations (all three destination kinds also covered by unit tests).
- Loaded/grouped map markers, point chooser, article return focus, photo enlargement from map, and empty map behavior in the empty build.
- Reduced-motion style and a browser-dispatched visibility-change event exercising pause/resume. Headless Chrome does not change document visibility merely by bringing another headless tab forward, so visibility was explicitly simulated at the browser API boundary rather than claimed as a native-tab acceptance run.
- Scenery still covers the window at the end of its animation loop; 1280px and 1920px scene captures and 1440px workspaces.
- Dynamic-module failure, retry, and missing-interior recovery.
- Phone-sized (390×844) notice, old-blog destination, explicit continuation, and no scene media requested before continuation.
- Home, Blog, Photos, Lab, About, and a canonical article remain usable; ordinary visits request neither scene async scripts nor scene media/map data.
- No unexpected page JavaScript errors in the main acceptance run.

## Screenshots inspected

Ignored local directory: `output/carriage/static-populated/`:

- `scene.png`, `scene-1280.png`, `scene-1920.png`
- `bookshelf.png`, `photos.png`, `photo-large.png`
- `games.png`, `map.png`, `mobile-notice.png`

Empty-build captures: `output/carriage/static-empty/`.

## Source and fixture boundaries

The original content repository cannot be read anonymously from this environment, and the local tracked content directory has no posts. Original Markdown source was not edited or fabricated as production content. For populated integration acceptance, public article payloads and public metadata were read from the existing site into ignored `output/carriage/`, and a disposable local Markdown fixture was derived from the public readable text. This fixture contains 36 posts, 11 photos, and 3 Lab items. Its photo originals point at locally cached public thumbnails; it is an offline acceptance fixture, not an original-resolution export.

The browser script supplies explicit offline article HTTP fixtures for race/retry/long-content tests and can supply downloaded public thumbnail fixtures for visual checks. Therefore screenshots prove rendering and interaction, not availability of external full-resolution originals or external game servers. Production hrefs and original references remain unchanged in application code. Public map points derive only from real public IDs/slugs; stale references produce a count-only diagnostic.

Build integration tests run actual generators in a disposable checkout-shaped temporary directory; they do not overwrite a running preview's public files or dist directory. The tracked generated site-data snapshot was restored after build verification to avoid committing fixture data.

## Review and remaining boundaries

An independent code-review subagent inspected the implementation against the OpenSpec artifacts. Its three important findings (map focus/scroll, photo scroll persistence, test output isolation) were reproduced and fixed. Re-review reported no remaining critical/important findings. The count-only diagnostic noted in minor feedback was also implemented and tested.

No production deployment, remote content mutation, commit, or push was performed. Map markers are representative locations rather than exact camera GPS. Asset prompts, local paths, geographic curation, and attribution are documented in resources/CARRIAGE_EXPERIMENT.md.


## Owner correction — lossless images and red-wolf side compartment

### Root cause and corrected acceptance

The first local preview converter used HTMLParser text extraction and omitted `<img>` elements. The saved original Kailash payload had 7 inline images while the served preview had 0. Controlled interaction fixtures did not catch this; that acceptance was insufficient. The text-only preview converter is retired and retained only under ignored revision output for audit.

The new `npm run build:public-preview` path validates and stages original published JSON bytes directly, with no HTML-to-Markdown conversion. It restores the tracked generated manifest in `finally`, rejects overlapping snapshot/output paths, validates downloaded article payloads before caching, and leaves an existing preview intact if validation fails. Cache snapshots are frozen; use a fresh cache directory when changing source origin. Normal production `build:static` remains unchanged.

### Character and camera

The owner explicitly identifies 加七 as a red wolf, not a fox. The supplied `GPT.png` turnaround and all four pages of the Chinese PDF were inspected. The latest instructions override the old PDF neck-cloth emblem: the cloth is a plain red-orange bib with no emblem, writing, star, or pattern. The revised character sits upright with hands in lap and both legs down, quietly looking out the window. The camera is diagonally across a foreground table, with a much larger side window at left. Bookshelf, photo board, console/cartridges, and globe have revised aligned hit regions.

Current local asset: `src/client/assets/carriage-interior-side-v2.webp` (~266.7 kB), generated with built-in imagegen from the supplied references, then edited for the requested upright pose/plain bib and window-only transparency. The earlier flat front-wall image is retired to ignored output. Details and prompts: resources/CHARACTER.md and resources/CARRIAGE_EXPERIMENT.md.

### Fresh verification

- Snapshot media-preservation regression first failed against missing staging behavior, then passed. It checks exact HTML, two image URLs, captions/links, canonical output, slug mismatch handling, existing-output preservation, and overlap rejection.
- `npm run check`: passed.
- `npm test`: 16 files / 100 tests passed.
- `npm run build:public-preview`: passed with original public content, followed by `verifyRelease('./dist')`: passed. Initial JS is approximately 79.3 + 189.1 = 268.4 kB raw, under the existing 270 kB cap.
- `node scripts/qa-carriage-content.mjs`: passed **without article or image response mocks**. All 36 article HTML bodies matched the saved public originals exactly, retaining 97 inline images. All 7 Kailash images loaded (`complete` and `naturalWidth > 0`) in both the bookshelf and canonical article page, with identical source URLs.
- `qa-carriage.mjs` against the static lossless preview passed the four container interactions, updated scene, failure/retry, keyboard/focus, map returns, mobile guidance, and lazy-loading checks.
- Inspected current screenshots: `output/carriage/revision/scene-red-wolf.png`, `article-images-bookshelf.png`, and `article-images-canonical.png`; updated multi-size interaction captures are under `output/carriage/revision/interaction/`.
- A separate snapshot code review found no critical/important issue. Its smaller overlap/failure-preservation/cache-validation suggestions were implemented and tested; frozen-cache behavior is documented.

No production deployment, source-content write, commit, or push was performed for this correction.


## Gentle smile, local character life and rail joints — 2026-11-05

The open-eye base now has a gentle closed-mouth smile and relaxed brow; upright window-facing pose, hands on lap, plain bib and side-compartment geometry remain intact. Built-in ImageGen produced the edited base and matching closed-eye frame. Saved assets: `src/client/assets/carriage-interior-smile-v3.webp` (292,882 bytes) and `carriage-blink-v1.webp` (261,780 bytes). Prompts are documented in resources/CARRIAGE_EXPERIMENT.md. The former neutral-expression base is retired to ignored output.

Local feathered eye and tuft patches share the scene coordinates and ignore pointers. Blinks occur twice per 10-second loop. Tuft movement stays below one degree around its root. A nested shared ride layer gives artwork and all hotspots a 320ms damped jolt every 6.4 seconds (maximum 1.8px) while leaving the header/workspaces fixed; it continues with a pointer over the scene. Reading/hidden states pause all layers, and reduced motion restores open eyes with no decorative animation.

Fresh evidence:
- New `qa-carriage-motion.mjs` first failed because the blink layer was absent, then passed after implementation. It samples both eye states, tuft transform, repeated rail cadence/settling, matched art/hotspot displacement, unchanged header, reading/hidden pauses and reduced-motion open eyes.
- Inspected `output/carriage/motion/{eyes-open,blink,tuft-movement}.png` and full scene `regression/scene.png`: relaxed smile, matching registration, no obvious mask seams or exposed edges.
- `npm run check` passed; `npm test` passed 100 tests across 16 files.
- Lossless `build:public-preview` and `verifyRelease('./dist')` passed. Initial bundle remains within the existing cap; scene and the two raster assets remain lazy-loaded.
- Broad browser regression passed desktop views, mobile notice, failure recovery, ordinary routes and scene asset isolation. `qa-carriage-content.mjs` passed without body/image mocks: 36 exact article bodies, 97 preserved inline images, all 7 representative images loaded in both views.
- Independent reviewer found no important issues in the expression/animation increment. `git diff --check` passed.

No deployment, commit or push performed for this increment.


## White object affordances and varied scenery — 2026-11-06

Four pointer-transparent white SVG contours now identify the bookshelf, photo board, console/cartridges and globe. Visible names are hidden at idle and shown on hover or keyboard focus; accessible names remain. Photo-board contours stop at the character occlusion rather than crossing the ear. Artwork failure keeps all names visible. The actual art and controls continue to share the ride transform.

Two built-in ImageGen landscapes were inspected and saved as `carriage-scenery-snow.webp` (207,714 bytes) and `carriage-scenery-sea.webp` (246,568 bytes), matching the lake's painterly style. Full prompts/paths are documented in resources/CARRIAGE_EXPERIMENT.md. Four mirrored repeat panels each carry an opaque lake base and snow/sea overlays with a 90-second gradual cycle. A faster SVG telegraph pole crosses the clipped window every 6.8 seconds. All new animation pauses during reading/hidden states; reduced motion shows a still lake without poles.

Fresh verification:
- `qa-carriage-scenery.mjs` initially failed with 0 contours instead of 4, then passed. Covers white stroke styles, idle/hover/focus names, keyboard and actual pointer activation, lake/snow/sea frames, opaque transition/loop coverage, in-window poles, desktop widths 1280/1920, reading/hidden pause, reduced motion and art-failure labels.
- The new harness initially tried a stable-element click after programmatic focus changes resumed the slow sway. Sampled animation states/transforms confirmed that cause. The test now moves the pointer onto the object first, matching real pointer interaction and triggering the existing hover pause before clicking; no forced click or production motion change.
- Inspected `output/carriage/scenery/{lake,snow,sea,transition,passing-pole,hover-label,scene-1280,scene-1920}.png` and current `regression/scene.png` for contour alignment, hidden idle labels, scenery distinction/coverage and pole clipping.
- `npm run check` passed. `npm test` passed 100 tests across 16 files. Lossless `build:public-preview` and release verification passed. The added media stays in the lazy scene module; initial JS remains under the existing cap.
- `qa-carriage-motion.mjs` passed blink, tuft, rail cadence, aligned controls, stable reading and pause/reduced-motion checks.
- Broad `qa-carriage.mjs` passed scene/container interactions, desktop sizes, fallback/retry, mobile guidance and ordinary route/media isolation with no page errors.
- The initial concurrent broad run timed out during a screenshot; a later isolated run reached ordinary article navigation and waited on remote photos. Navigation isolation now waits for DOM readiness and the actual React app instead of remote original-image completion. Subsequent full run passed.
- Real unmocked media checks initially timed out after 60 seconds while one 10,711,731-byte original (`IMG_4174.JPG`) was still downloading; its response was HTTP 200 and all seven images had nonzero natural widths. With the explicitly documented `QA_MEDIA_TIMEOUT=180000`, `qa-carriage-content.mjs` passed: all 36 article HTML bodies exact, 97 inline images preserved, all 7 representative images completely loaded in both bookshelf and canonical views. No article/image responses were mocked or replaced. Failure diagnostics redact media query credentials.
- Independent section-8 review found no actionable issues. `openspec validate add-experimental-train-carriage` and `git diff --check` passed.

Mapping investigation: the geographic source of truth is `config/carriage-placements.json`, with explicit longitude/latitude and typed post-slug/photo-ID targets. Build validation omits unavailable/private references and emits `/data/carriage.json`; the browser performs Mercator placement and nearby-point grouping. Existing admin routes/UI have no placement editor or write endpoint. The documented current edit/rebuild flow and potential future content-store/admin integration accurately reflect this boundary; no admin editing feature is claimed.

No production deployment, commit or push was performed.


## Withdraw rejected contours and create refresh-carriage skill — 2026-11-06

Removed the permanent contour SVGs, guessed path data and contour CSS. The existing controls keep hover/focus text and artwork-failure labels as an interim usable scene. Updated the current spec and marked the older contour design decision superseded so it cannot be mistaken for the current requirement.

The reusable skill source is `.codex/skills/refresh-carriage/SKILL.md`, with `agents/openai.yaml` metadata. Product/allocation/output rules live in `resources/CARRIAGE_CURATION.md`, linked from AGENTS.md and the skill. Installed a non-overwriting local discovery symlink at `~/.codex/skills/refresh-carriage` pointing to the repository source; verified identical readable SKILL bytes through that entry.

Contract: read every current published article body and inspect real photography; record authoritative source freshness, inventory hashes/deltas and per-item semantic coverage. Latest 1 post + 1 photo go on the table, next 3 posts on visible shelves, next 10 actual photos on the wall, older items in complete lower collections. Publication-date sorting and content-change detection are explicitly separate because current types have no updatedAt. Ground objects in the source, retain real photo pixels, and derive future hover/focus contours from actual object alpha or verified masks. Future scene creation must include typed/validated manifest integration, not just generated artwork or JSON.

Verification:
- The updated browser expectation first failed with 4 contour SVGs when 0 were required; after removal `qa-carriage-scenery.mjs` passed no permanent contours, idle/hover/focus labels, keyboard and pointer opening, all three landscapes/poles, pause/reduced motion, desktop widths and artwork failure. Inspected `output/carriage/scenery/lake.png`: no white contours or idle tags.
- `npm run check` passed; `npm test` passed 100 tests / 16 files; lossless public-preview build and release verifier passed.
- Skill quick validator passed using isolated `uv run --no-project --with pyyaml` (host Python lacked PyYAML). All skill Markdown file references resolved to existing repository files. No dependency was added to the project for metadata validation.
- Read-only baseline scenario identified the existing runtime's inability to consume per-content manifests; a fresh independent agent then applied the written skill to a 15-post/14-photo scenario. It allocated P1/F1 to table, P2–P4 to shelves, F2–F11 to wall and older items below; detected edited-old-article/source-freshness boundaries; correctly reported an unavailable F7 as one missing wall image without fabricating or substituting it; kept the accepted baseline unchanged and did not claim execution.
- Independent review found no critical/important issues. Its minor stale-design wording finding was corrected. `openspec validate add-experimental-train-carriage` and `git diff --check` passed.

Scope boundary: this iteration authors/installs the skill and withdraws the rejected contours. It does not claim the first content-curated scene has been generated, that individual-object runtime integration already exists, or that automatic refresh/deployment has been installed. Those are the work performed when the owner invokes the new skill. No images generated, deployment, commit or push for this increment.


## First executed content-curated refresh — 2026-11-06

### Source, full coverage and curation

The owner explicitly invoked `$refresh-carriage` for complete scene creation and runtime integration. GitHub credentials were not configured locally, so this run fetched a new public snapshot under `output/carriage/curation/20261106-first/snapshot` from `https://plusplus7.com`; it did not reuse the frozen earlier preview cache. The public manifest hash was rechecked after retrieval and was identical. The accepted inventory records source generatedAt, actual snapshot retrieval time, SHA256, every full article payload fingerprint and photo source/ETag/display-asset fingerprints. This is the initial inventory; no fabricated updatedAt or historical edit delta is claimed.

Two isolated reading tasks read all 36 full original article HTML bodies, including code/tables and inline media context, and checked exact source excerpts. The actual 11 public photographs were downloaded, decoded, inspected as a labeled-index contact sheet and individually accounted for. All 11 thumbnail/display assets decoded; all 11 original endpoints returned HTTP200 image responses. Source coverage and semantics are retained in `config/carriage-curation.json`, and accepted IDs/fingerprints in `config/carriage-inventory.json`.

The newest article becomes a hiking field journal about the Kailash circuit and letting go of pace/achievement fixation. Three next articles become a physical permission clamp/audit notebook (Clawclamp), certificate scroll with Mexican-hat bookmark (CT Logs/Axeamigo), and CPU with cache-timing study cards (Meltdown/Spectre). All remaining 32 articles are explicitly reachable in six lower collections: journeys/tickets/maps, games/music/creator recordings, algorithms/number theory, early machine learning, systems/security/blog history, and growth/reading/bookkeeping. The early `2013.ML.kMeans` slug was correctly interpreted from its kNN body rather than guessed from its slug.

Photos are independently date/ID sorted: latest Peiku Tso print on the table, next ten actual photographs directly on the corkboard. Every object has explicit original post/photo targets or a complete typed historical target list.

### Delivered runtime and artwork

`config/carriage-scene.json` now drives 21 objects: 2 table items, 3 shelf artifacts, 10 directly visible wall photos, and 6 historical collection objects. No four category hotspots remain. Small footer shortcuts preserve complete archive, Lab and map access. Existing Reader, photo dialog/spread, map and cartridge destinations are reused. Article selections persist per collection and all-article view; closing restores source focus.

The room is a cohesive opposite-seat side-window compartment retaining the red wolf's relaxed upright pose/plain bib. Built-in ImageGen produced the base, matching closed-eye frame and recent/history sprite atlases; selected assets are under `src/client/assets/curated/`. Actual photographs are decoded/resized source pixels, never generated approximations. Full prompts, tool choice and asset pipeline are maintained in `resources/CARRIAGE_ARTWORK.md` and the run's `generation.json`. Sprites use delivered-alpha silhouettes (2px extraction grid, alpha threshold100) for both hit paths and hover/focus contours; generated-image temporary paths are not runtime dependencies. Inspected final 1280/1920 scenes and open/closed portraits show aligned contours, readable actual photos and no persistent overlays.

The shared scene validator validates version/canvas/geometry/IDs/rotation/compiled assets/action shapes and filters unavailable published references. The public helper strips all curator evidence and publishes only current-public referenced photo display bytes under SHA256 paths, cleaning stale copies on rebuild. No static registry of all prior photo binaries remains. Ordinary blog routes do not load the scene data/artwork.

### TDD, review and fresh verification

- Shared manifest baseline:47 expected failures against placeholder resolver, then52 targeted tests passed after historical sprite coverage. Build integration first failed because `/data/carriage-scene.json` did not exist, then actual generation passed. The new curated browser check first failed0 objects versus21, then passed after runtime integration.
- Independent review found3 important issues: static copied photographs surviving unpublication, evidence text surviving partial target filtering, and reopened collection selection resetting. Privacy regressions failed11 cases before fixes; selection-close-reopen browser check first reopened the wrong first article, then passed after per-collection saved selection. Re-review reported all3 fixed and no new critical/important issues; reviewer reran63 focused tests successfully.
- `npm run check`: passed. `npm test`:18 files /163 tests passed. Alpha silhouette self-test: passed. Lossless fresh-snapshot build and `verifyRelease('./dist')`: passed; ordinary initial JS remains within the existing cap.
- `qa-carriage-curated.mjs`: passed21 objects, exact2/3/10 near-content counts, all11 real display photos decoded,4 direct article targets,11 direct photo targets,32 historical posts reachable, pointer/keyboard/hover, focus recovery, saved selection, two desktop widths and manifest error/retry. Captures: `output/carriage/curation/20261106-first/browser/`.
- Broad `qa-carriage.mjs`: passed desktop/container/viewer/retry/mobile/ordinary-route isolation, with no page errors. Adapted motion check: blink/tuft/rail cadence/aligned object targets/stable reading/pauses/reduced motion passed. Scenery check: contextual object labels, lake/snow/sea, poles, failure labels and paused/reduced states passed.
- `qa-carriage-content.mjs` against the NEW snapshot, without article/image mocks: all36 article HTML bodies identical,97 inline images retained, all7 representative Kailash images completely loaded in both reader and canonical page. Original photo HEAD checks:11/11 HTTP200 image responses. Historical source HTML/relative or external media references are retained verbatim; this run does not claim every legacy third-party image was independently rehosted or tested.
- Skill metadata validator and OpenSpec validator passed; `git diff --check` passed. Skill and product resources now document the implemented manifest pipeline so future invocations update it rather than reimplementing the initial bridge.

The inventory is accepted for the validated local scene. No production deployment, source-content mutation, commit or push was performed.


## Close upper-body framing, wall travel map and manual visits — 2026-11-06

The room and registered blink were edited with built-in ImageGen into `carriage-interior-upper-body.webp` / `carriage-blink-upper-body.webp`; the wolf now sits near the table with only head/shoulders/upper torso visible, relaxed smile and plain bib retained. Upper wall space holds a real world map and separate photography board. Eye/tuft masks moved to the new head coordinates; sampled open/closed portraits were inspected for registration/seams. New generation prompts are in `resources/CARRIAGE_ARTWORK.md` and the revision's `generation.json`.

The configurable `map` scene object renders the actual bundled Mercator basemap and red raw-location pins, opens the existing expanded map and shares the ride transform. The ten real wall photographs use individually varied positions, offsets and rotations instead of parallel rows. Article/photo identities and original display pixels remain unchanged; recent shelf objects were recalibrated to the revised cubbies. The scene now has22 objects while the2 table/3 shelf/10 wall/32 older-post allocation remains intact.

`config/carriage-trips.json` is an EMPTY owner-editable array, not a seeded fictional journey. Records support id/title/coordinates/published plus optional real ISO date and original-content targets. Published targetless records survive reference filtering and show only their title/date. Both build paths merge them with legacy content placements; point-ID collisions fail generation. Nearby grouping preserves all independent visit metadata and content targets. Full map direct opening is retained for ordinary single-content points; visits with no content display metadata rather than fabricated actions.

TDD and fresh evidence:
- Trip resolver baseline38 failures→39 passing trip tests; configurable map asset3 expected failures→green validation coverage. Integration test first failed because a standalone test trip was not emitted, then passed against both resolved legacy and standalone records.
- Wall-map browser test first failed because no wall-map button existed, then passed visible red pins, targetless title/date selection with no content actions, irregular10-photo positions, keyboard/focus return, HTTP503 retry and two desktop widths. Synthetic trip is confined to an intercepted browser fixture; final captures are reloaded WITHOUT the fixture and show only10 actual configured locations.
- Independent review reproduced a malformed HTTP200 map response crashing the whole scene. Added full wire-shape validation (24 new red→green cases) and moved validation/grouping before all state commits. Browser malformed-response test failed before fix, then passed scene survival/error/retry. Re-review found no critical/important issues and reran63 focused trip cases.
- `npm run check` passed; `npm test` passed19 files /229 tests. Lossless accepted-content build and release verifier passed. Initial ordinary bundle remains within the existing budget.
- `qa-carriage-curated.mjs` passed22 objects,2 table,3 shelf,10 wall,11 decoded real photo displays, exact article/photo targets,32 historical posts, focus/hover/selection preservation and scene retry. Updated motion samples passed blink/tuft/rail/aligned targets/pause/reduced behavior. Broad interaction/mobile/ordinary-route isolation and scenery/pole/failure-label checks passed.
- Actual unmocked 1280/1920 captures: `output/carriage/curation/20261106-wall-map/browser/scene-1280.png` and `scene-1920.png`. Inspected final frame: lower body hidden, both wall displays clear, no photograph covers map/face, red points legible and no persistent object contours.
- `refresh-carriage` and linked character/product/curation/QA resources now require this upper-body framing, irregular real-photo layout, persistent dynamic wall map and preservation of owner manual trips across refreshes. Review's read-only future-run exercise confirmed a new published targetless trip is retained without inventing content or requiring image regeneration for JSON-only edits.

Accepted local inventory updated with current scene/trip/placement fingerprints and previous-scene hash. Snapshot/article/photo content was not changed by this layout revision. No production deployment, content publication, commit or push was performed.


## Natural seated height correction from owner reference — 2026-11-06

The owner rejected the previous low position and supplied a reference showing a naturally upright passenger beside the window. The previous ear-tip constraint had pushed the character down too far. The new accepted artwork raises the head/eye line, shows complete shoulders and a normally proportioned upper torso, and keeps the lower body behind the tabletop. The owner reference is retained at `resources/assets/carriage-seat-reference.png`; authoritative character and refresh-skill instructions now explicitly preserve natural seat height and prohibit a head merely peeking above the table.

The raised pose overlapped the old map area, so the static room was edited to put three near-article cubbies above the head and stack the real wall map and irregular real-photo wall on the far right. The final selected base/blink are `src/client/assets/curated/carriage-interior-natural-seat.webp` and `carriage-blink-natural-seat.webp`. All22 content/map objects remain; article/photo IDs,2 table items/3 near articles/10 wall photos and32 older articles are unchanged. The eye mask now centers at58.3%/35.8% and the tuft patch at60.4%/22.9%, with its root adjusted to63%/30%. Full prompts/tool provenance are in `resources/CARRIAGE_ARTWORK.md` and `output/carriage/curation/20261106-seat-height/generation.json`.

Verification: lossless build passed; curated browser checks passed22 objects, all real photographs decoded, exact article/photo targets, archives/focus/selection/retry and1280/1920 captures. Motion check passed blink/tuft/rail/aligned targets/reading/hidden/reduced states; sampled open/closed portrait captures were inspected and aligned. Wall-map/standalone-trip/retry/malformed-data tests passed. TypeScript check,229 tests across19 files, release verification and skill metadata validation passed. Independent visual/code review reported natural seating, clear displays and no material overlap/seam concerns. Captures: `output/carriage/curation/20261106-seat-height/browser/scene-1280.png` and `scene-1920.png`.

Local scene/inventory accepted; no deployment, content mutation, commit or push performed.


## Fixed viewport app, period atlas and grounded tabletop — 2026-11-06

Successful scene UI now occupies a fixed viewport with no page header, introduction, footer or shortcut menu and no document scroll. The complete authored canvas fits the viewport ratio with a subdued ambient backdrop in unused area. Reading/gallery/map/game panes own their scrolling. CarriageEntry adds/removes a route-scoped document class, and exit restores normal blog scrolling. The old return link is now an alpha-fitted physical RETURN ticket; physical console/album objects retain Lab/gallery access. The scene has25 objects while original article/photo allocations and32 older-post coverage remain intact.

Shared schema accepts compiled return-ticket/console/album keys, a fixed blog action and optional finite surface/tiltX/skewX metadata. Arbitrary CSS/URLs are rejected or stripped. The renderer projects actual art, alpha hit paths and white contours in one plane; alpha-derived close contact and short diffuse cast shadows respect upper-left light. Wall/shelf surfaces use restrained shadows. No hover lift or hit/image drift is introduced; tooltip labels remain outside the projected plane and tabletop/right-edge labels stay within the scene.

Both maps now reuse AntiqueAtlas: actual Mercator shoreline geometry printed as subdued transparent ink over generated aged atlas paper, with fine geographic grid, serif/italic labels, border and compass. Dynamic visit coordinates remain unchanged. This is a1920–1950 print-inspired material treatment, not a claim to historical political boundaries. Built-in ImageGen produced paper and3 app sprites; exact paths/prompts are in resources/CARRIAGE_ARTWORK.md and this revision's generation.json. Real photography remains unchanged source pixels.

TDD/review/fresh evidence:
- Shared schema red24 cases→green88 scene tests; full suite now19files/254tests. Atlas extraction retained detached console accessory with a self-test and actual-alpha contour inspection.
- New qa-carriage-app first failed at1280×720 because the document app was990px tall. After implementation it passed5 viewport ratios (1280×720,1440×900,1920×1080,1024×768,2560×1080), app/artboard bounds, wheel no-document-scroll, internal long-reader scrolling, gallery/game/antique full-map access, physical ticket exit and restored ordinary-page scrolling.
- Independent review found no exit while manifest loading or when a valid empty/missing-return-object scene loaded. The empty-scene browser fixture failed before the fix. Loading, error and ready-without-return-object states now expose readable blog links, while normal ready scenes retain only physical controls. Delayed/empty fixtures passed; fallback shell text/button colors were made explicit. Re-review found no critical/important issue.
- Curated browser check passed25 objects, exact2 table/3 shelf/10 wall recent-content allocation,11 decoded real photo displays, all direct article/photo targets,32 older posts, selection/focus persistence and recovery. Existing broad QA was updated to discover physical controls and the actual album title; passed desktop/failure/mobile/ordinary-route isolation with no page errors.
- Motion/scene/scenery checks passed blink/tuft/rail/shared target transforms, stable app frame, reading/hidden/reduced pauses, window loop/poles and contextual labels. Wall-map tests passed independent targetless visit, coordinate points, HTTP503 and malformed HTTP200 retry.
- Lossless build, npm run check, release verifier, skill metadata and OpenSpec validation passed. Real unmocked article/media check again retained36 exact HTML bodies/97 inline images and loaded all7 representative article images in both internal reader and canonical route. No article/image mocks in that check.
- Inspected fullscreen/browser/scene-1440x900.png plus five viewport captures for grounded objects, aged-map appearance, complete scene bounds and absence of external page chrome. Current skill/resources explicitly require these outcomes, including internal scrolling, fallback exits, numeric plane fields and physical shadow/hover alignment.

Accepted local inventory updated; prior scene JSON was reconstructed and verified against its accepted SHA256 before saving alongside the prior inventory. Existing base/character assets were retained. No production deployment, content publication, commit or push performed.

## 2026-11-06 — Window seams, substantial poles and owner map editing

- Root cause: four repeated scenery panels flipped every even panel, producing visible bilateral mountain/cloud seams. Replaced with one unmirrored 200%-wide panorama and a 60-second eased alternate pan (120-second round trip). Existing 90-second lake/snow/sea fades and motion pauses retained. Window coverage inspected at 0/30/59.99/60/60.01/90/120 seconds; no mirrored join or reset edge.
- Near railway mast SVG width increased from 5% to14% of window, with thick tapered shaft, two crossarms, insulators, braces and short mounting details. Remains decorative, faster than scenery and masked behind interior. No new raster generation or source photo edits. Screenshot inspection: `output/carriage/scenery/{lake,snow,sea,passing-pole,pan-*}.png`.
- Added `CarriageMapStore`: legacy placements/trips seed before first save; atomic single-file owner override thereafter, SHA revision conflict protection, queued writes, private0600 temp+rename, strict coordinate/date/ID/target validation, no silent fallback on corrupt override. Both production generator and lossless preview use the same store. Standalone dotenv test verifies CARRIAGE_MAP_PATH works outside env.ts callers.
- Owner-only GET/PUT `/api/carriage-map` inherit existing authentication, origin and CSRF controls. UI “旅行地图” edits coordinates, multiple article/photo refs, independent visit title/date/publication and targetless visits; add/delete/save/reload, unavailable-target cleanup, errors and explicit discard/reload supported. Hidden-but-mounted manager retains edits while switching tabs. Save/load disables entire editing fieldset.
- Tests-first: store interface initially threw “not implemented” (4 failures); API read initially404; browser initially missing map tab and panorama count4 instead of1. Independent review found pending-save edits could be overwritten and standalone preview lacked dotenv loading. Added delayed-PUT disabled-control assertion (red) and child-process dotenv regression (red), fixed both, re-review found no important issues.
- Fresh verification: `npm run check`; `npm test`21files/261tests; targeted store/API7tests; lossless preview36articles; release verifier passed; `git diff --check`; OpenSpec validation. Fixture override preview build proves82.5 longitude, real retained targets, targetless public visit and private visit filtering; immediately rebuilt without fixture so current preview contains only actual10configured points.
- Browser: scenery pan/three-scene/pole/pause/reduced-motion; fullscreen5ratios/no-document-scroll/internal reader/exit; wall-map targetless fixture/recovery; broad mobile/ordinary-route/lazy isolation; blink/tuft/rail tests all passed. Map UI fixture verifies add/edit/remove/multiple target selection/save/reload/invalid coordinates/stale409/delayed PUT. Isolated real Express API+actual built admin verifies real login cookie+CSRF, PUT persistence, new store instance and reload using existing published content; only temporary map modified and removed. Captures: `output/carriage/map-admin/editor.png` and `live-real-content.png`.
- Current local services: static preview4100, existing Rsbuild3000, started local owner API4000 with trusted originlocalhost3000. No actual map edits, production deployment, commit or push. Owner map override is local content; documented persistent-path backups, source priority and publish step in resources and refresh skill.

## 2026-11-06 — Homepage animated entrance integration

- Kept `/` and the editorial blog as primary entry. Wrapped the existing responsive window-side wolf picture in a real SiteLink to `/lab/carriage`, accessible name “进入加七的旅行车厢”. Warm-paper invitation “点击进入车厢 →” appears only on hover/focus. Existing article/photo/Lab navigation remains intact.
- New independent lazy `HomeCarriageMotion` draws a single wide unmirrored scenery layer through the original homepage window silhouette, a60-second eased alternate pan, and an occasional local feathered closed-eye frame. No poles, carriage/rail shake, sway or tuft movement. Original responsive picture stays beneath all layers; failed module/assets and reduced motion retain it. IntersectionObserver/document visibility pause effects and cleanup on route exit are verified.
- Built-in ImageGen produced a registered full-frame closed-eye edit at exactly1672x941; only the116x100 eye patch enters the runtime (inlined small WebP). Window texture is an optimized52.4kB existing scene image, separate homepage filename and runtime path. Prompt/source/deliverable paths are in resources/CARRIAGE_ARTWORK.md; no external temporary runtime dependencies.
- TDD: new home browser test initially failed because the hero link did not exist, then passed after integration. Existing broad QA caught loss of retry when an additional lazy entry failed; traced to React.lazy caching a caught fallback. Restored explicit reload retry plus normal blog exit, reran broad failure/unblock/retry sequence successfully. Independent review reproduced the same issue, then confirmed the recovery fix with no other important findings.
- Fresh verification: npm run check; npm test21files/261tests; lossless public build36articles; verifyRelease passed with initialJS~267.3kB below270kB cap; git diff --check. Home browser checks pan start/middle/turnaround/return, blink, stable bounds, pointer/focus hint, keyboard direct entry/Back,390px layout and mobile notice at destination, reduced motion, hidden/offscreen pause, texture failure fallback and no full-room requests. Existing broad desktop/mobile/ordinary-route/async failure/art failure regression passed. Fullscreen app regression passed5ratios and restored blog scroll.
- Captures: output/carriage/home-entry/{start,middle,turnaround,return,blink,mobile}.png. Inspected open/closed frames for stable expression and clipped landscape; all runtime layers share original1672x941 coordinates. No production publish, merge commit or push performed; local homepage preview is http://localhost:4100/.

## 2026-11-06 — Perceptible homepage movement and classical invitation

- Root cause measured at1440px desktop:60s eased half-cycle starts at near-zero velocity, moving only0.481 rendered pixels over the first2seconds. Added browser acceptance >=18px (red at0.481), then changed to24s eased half-cycle with-6s phase so the page arrives already moving. Fresh measurement23.170px/2s; ends retain eased reversal and no interior movement. Updated captured phases for the new period.
- Replaced dark generic label with warm parchment and sepia ink, Songti/STSong Chinese serif, .17em spacing, fine inset double rules, small botanical printer ornament and separate serif arrow. Hover/focus visibility and existing accessible direct link preserved. Screenshot inspected at output/carriage/home-entry/start.png; main wording unchanged. No new raster assets or network font dependencies.
- Fresh npm run check; npm test21files/261tests; lossless36-article build; release verifier; home browser pan/blink/layout/hover/focus/link/Back/mobile/hidden/offscreen/reduced-motion/failure/isolation passed. git diff --check. No publication, commit or push.

## 2026-11-06 — Homepage glass/frame peeling repair

Root cause reproduced using original1672x941 source pixels: approximate mask included wolf chin1210,362 and lower rail1100,536, but omitted actual glass1222,420. Source-registered SVG landmark test failed on all three. Traced frame, forehead tufts, muzzle and chin directly against an enlarged coordinate-grid inspection, then replaced the clip with the registered curved boundary. Additional glass landmarks1215,195 and1220,260 cover the previously retained green wedges at the forehead. No broad blur, scene re-generation, character edit, movement-speed change or new runtime asset.

Fresh checks: source geometry landmarks pass; home browser interaction/motion/hidden/offscreen/reduced/failure/lazy/mobile regression passes; npm run check; npm test21files261tests; lossless36-article build; release verifier; git diff --check. Enlarged2x native-size window/head crops at0/8/18seconds saved and inspected in output/carriage/home-entry/edge-{start,middle,turn}.png. Frame/chin remain opaque, full glass moves, no peeled strip/wedges.

## 2026-11-06 — Return ticket opens homepage

Changed only the physical `blog` action destination from `/blog` to `/`. Browser regression first failed with actual `/blog/`, then passed with home heading “我是加七”, no carriage-mode class and restored document scrolling. Updated spec/design/skill runtime destination. Fresh check,261tests,36-article lossless preview build, five-ratio fullscreen/physical exit browser test and release verification passed. No deployment.

## 2026-11-06 — Authorized production deployment preflight

Owner explicitly requested deployment. Dedicated SRE found production API is loopback-only but new entrypoint would bind all interfaces. Real entrypoint child-process regression was red with address::; explicit127.0.0.1 bind fixes it. Local typecheck and22files/262tests pass. Source exported server permits real startup/shutdown in this integration check. Deployment status, exact remote commands, active release and rollback will be recorded separately under resources/DEPLOY_2026-11-06_CARRIAGE.md by SRE.
