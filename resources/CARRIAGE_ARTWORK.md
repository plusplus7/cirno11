# Current carriage artwork — natural seat height

Current assets: `src/client/assets/curated/carriage-interior-natural-seat.webp` and `carriage-blink-natural-seat.webp` (1670×941), generated/edited with built-in ImageGen. The current accepted pose has a higher natural passenger eye line, complete shoulders and normally proportioned upper torso above the table. [Owner-supplied seating reference](assets/carriage-seat-reference.png); identity authority: [CHARACTER.md](CHARACTER.md).

Future refreshes should preserve this accepted seat height. The correction prompts below record a one-time change from the prior low-seated version; do not repeatedly raise the character on every refresh. The rejected numeric instruction placing ear tips no higher than35% is superseded.

Three recent artifacts occupy the short shelf above the head. The actual world map and real photography wall are stacked on the far right, fully clear of the character. Their geometry is in `config/carriage-scene.json`; the map/red points and all photographic pixels remain independent runtime layers. Original scenery and motion are retained, with new registered eye/tuft masks.

Transparent sprites remain in `src/client/assets/curated/`; delivered-alpha contours are in `src/client/carriage/sprite-contours.json`. Extract3×2 recent atlas with `node scripts/prepare-carriage-sprites.mjs <atlas>`; extract2×2 history with `--history <atlas>`; validate with `--self-test`. Runtime never depends on generation temporary files. Full refresh contract: [CARRIAGE_CURATION.md](CARRIAGE_CURATION.md).

## Production correction prompts (provenance)

### Seat-height correction

```text
Use case: precise-object-edit. IMAGE1 is the EDIT TARGET: existing transparent-window1670x941 interactive carriage base. IMAGE2 is a POSTURE/SEATED HEIGHT REFERENCE ONLY. Correct the sunken low seat of the wolf in image1 to a natural upright window-seat position like image2. Raise his head and shoulders substantially (roughly a quarter of image height), show a naturally proportioned full upper torso above the tabletop, with ear tips near the upper part of the window and eye line at a normal seated passenger height; do not make him look like a child barely peeking above the table. Keep only upper body, no knees/legs. Preserve exactly red-wolf 加七 species/colors/cream markings/red iris/upright ears/bent tufts, plain UNPRINTED red-orange bib, white shirt/brown cape, relaxed gentle closed-mouth smile, looking LEFT out the window. He is not a fox. Keep the current room/table/window alpha and BOTH blank wall display areas and the three empty right cubbies. To keep the wall displays unobstructed, move his seat a little toward the window/left as necessary, rather than placing his raised face in front of the map or photos; aim head wholly just LEFT of the upper-middle map frame, and upper torso naturally centered over the seat, not stretched. Match reference2's natural head-to-table/shoulder relationship, not reference2's different room or props. Preserve current canvas/framing and large window-only transparency, lower-left collection shelves, empty tabletop for existing code-rendered artifacts, and blank world-map/photo-board/cubbies for actual overlays. No new photograph, camera, journal, text, map drawing, UI or extra object. Anatomy, shoulders and posture must be natural.
```

### Clear wall display arrangement

```text
Use case: precise-object-edit. Preserve the red wolf in this image EXACTLY: current higher natural seat height, head/ears/tufts/face position and size, upright full upper torso, calm slight smile looking left, plain red-orange bib, brown cape/white shirt, lower body hidden by tabletop. Do not lower him again. Change ONLY the wall display furniture so no overlays will cover his head. REMOVE the current blank square frame behind his head and use its uppermost space x=56%-74%, y=4%-15% for ONE SHORT HORIZONTAL DISPLAY SHELF divided into THREE empty side-by-side compartments, entirely above the wolf's ear tips. On the FAR RIGHT WALL x=76%-99%, stack TWO EMPTY DISPLAY FRAMES vertically: upper nearly square parchment world-map frame at y=3%-29%, lower generous blank cork photography board at y=32%-69%. They must be wholly to the RIGHT of the wolf, not behind his face/ears. Remove old vertical three cubbies and previous large single corkboard to make this wall arrangement. Leave all frames/shelf empty: actual map, real photographs and technical objects added by code. Keep lower right drawers if space remains. Preserve exact1670x941 canvas, window shape and alpha transparency, green seat, lamp, foliage, lower-left books/compass and foreground empty wood/woven tabletop. No drawn maps, no photos, no writing, no additional props or people. Cohesive current warm painterly amber-light wood textures.
```

### Registered closed eye

```text
Use case: precise-object-edit. Create the registered closed-eye frame for this exact naturally higher-seated red wolf carriage. Change ONLY his visible eye to a softly closed relaxed eyelid; keep the same gentle smile. Preserve exact face/head/tuft/ear position and size, full upright upper torso above table, plain bib, current upper three-cubby shelf, two stacked blank right wall frames, complete room/canvas and window alpha. No other changes.
```

## curated-sprites-prompt

```text
Use case: illustration-story. Make a production transparent sprite sheet, THREE equal columns by TWO equal rows, 1536x1024 wide, six separate objects each centered wholly within its own cell with generous transparent margins and NO touching between cells. True alpha background everywhere between objects. Warm painterly vintage train-carriage illustration, amber light from upper left, three-quarter passenger-eye view, coherent wood/leather/brass/paper textures. Top left: open worn leather hiking field journal with a simple hand-drawn mountain circuit and a small compass, beige pages, no readable lettering. Top center: small brass mechanical permission clamp gripping a cream policy card with subtle branching diagram, resting on a thin brown audit notebook. Top right: cream certificate paper scroll with green wax seal, tiny dark-green folded Mexican-hat-shaped bookmark, tied with twine. Bottom left: dark square CPU chip propped on a small wooden display stand with two cream cache-timing study cards, tiny restrained line diagram no words. Bottom center: irregular three-item bundle of old leather notebooks, aged ticket slips and rolled maps tied by cord. Bottom right: vintage compact black-and-brass camera beside a closed small burgundy photo album. No people, no background, no rectangular scene tiles, no cell borders, no cast shadow extending far from silhouettes, no UI outlines, no text, no watermark. Keep objects bold and individually identifiable when small, not tiny scattered clutter.
```

## curated-history-prompt

```text
Use case: illustration-story. Production transparent sprite atlas with FOUR separate objects in a TWO columns by TWO rows grid, 1024x1024 canvas, each object entirely within its equal square cell, centered, with generous true transparent gaps and no overlap. Same warm amber painterly vintage train-carriage illustration style: textured leather/paper/brass/wood, upper-left warm light, passenger-eye three-quarter view. Top left: folded road-trip map, a brass pocket compass and a small bundle of train/admission ticket slips, travel memorabilia. Top right: a clearly recognizable wooden 3x3 sliding eight-puzzle board with eight plain wooden tiles and one empty square, beside a small stack of arithmetic graph-paper cards; no random extra tiles. Bottom left: open cream graph-paper notebook showing a colored scatterplot of neighbor points on one page and a simple smooth descending learning curve on the other, a short pencil laid across its edge. Bottom right: three black vintage floppy disks and a small green printed-circuit board together with an unlettered cream 4-by-4 grid study card, physical systems/security memorabilia. No labels, typography or text, no people, no background/table, no cell borders, no UI outlines, no extensive cast shadows. True alpha around each complete object; preserve bold legible silhouettes when shown small.
```



## Full-viewport app props and period atlas material

The room/character base remains the accepted natural-seat image. New app props are `src/client/assets/curated/return-ticket.webp`, `console.webp` and `album.webp`, extracted from the first three cells of a2×2 atlas with `node scripts/prepare-carriage-sprites.mjs --app <atlas>`. Decorative fourth cell is not shipped. Actual-alpha contours retain substantial detached accessories, including the small game cartridge.

`atlas-paper.webp` supplies real raster paper grain; `carriage-world-antique.svg` is the original real geographic path with transparent background/subdued ink, not a generated map. `AntiqueAtlas.tsx` adds fine geographic grid, serif/italic labels and compass decoration, with dynamic visit pins above these layers. Both map views share this material.

Props use validated surface/perspective metadata and alpha-derived close contact/cast shadows, all in the same transformed SVG plane as hit paths/outlines. Labels remain outside the plane. Scene fitting is viewport-based with no external page chrome or document scroll.

### Physical app props atlas

```text
Use case: illustration-story. Make a true-alpha production object sprite atlas, 2 columns by 2 rows, square canvas with large transparent gutters and each complete object centered within its own equal cell. Match warm painterly vintage train-carriage art, amber upper-left illumination, textured leather/brass/paper/wood, three-quarter slightly top-down tabletop view. Top left: an old cream1930s railway RETURN ticket, clipped corners/perforation and small burgundy circular return-arrow stamp, restrained printed word RETURN, worn edges, ticket lying flat, no lanyard. Top right: compact handheld game console in dark burgundy and brass with a tiny unmarked cartridge beside it, tasteful painted physical object, lying flat at a shallow angle. Bottom left: closed old dark-green leather photo album with worn corners and a small actual blank photo-paper corner peeking out, book lying flat, substantial thickness. Bottom right: small antique fountain pen on a plain folded cream card (decorative only). Keep the same camera/perspective/lighting across all four. Objects have subtle close contact shading only; no large detached shadow, no backdrop/table/scene, no people, no UI outlines, no frames around cells, no extra objects, no text other than RETURN on the first ticket. Preserve transparent negative space around every silhouette.
```

### Old atlas paper

```text
Use case: stylized-concept. Create a square full-bleed scan-like texture of old1930s atlas paper, pale warm ivory and muted honey fibers, subtle uneven ink-soaked grain, faint age freckles near edges, one delicate vertical and horizontal fold, very restrained foxing, slight handling marks. The center stays light and low-contrast so a real geographic line drawing can be overprinted legibly. No map, continents, writing, letters, border, objects, torn holes, heavy burn marks, vignette darkness or modern graphics. Flat diffuse document-scan lighting, detailed paper fibers, tactile antique print-stock rather than crumpled parchment.
```

### 2026-11-06 window seam correction
No new raster generation: keep lake/snow/sea originals, remove mirrored duplicates and pan one oversized source back and forth. Railway mast stays native SVG, now substantial with tapered shaft and structural details. Inspect `output/carriage/scenery/pan-*.png` and `passing-pole.png` at every refresh; “seamless” asset wording is never sufficient without moving-frame inspection.

### 2026-11-06 homepage entrance animation

Preserve the independent existing `src/client/assets/home-window-fox-lap-preview.jpg` composition. Built-in ImageGen edit (not CLI) produced a registered closed-eye full frame, saved for provenance at `output/carriage/home-entry/blink-source.png`; the selected local runtime patch is `src/client/assets/home-wolf-blink.webp` (crop1218,234/116x100), feathered through an eye-only SVG mask. Generated frame dimensions exactly1672x941. The optimized standalone scenery is `src/client/assets/home-window-pan.webp` (1200px/52.4kB), derived through format/size optimization from existing scenic artwork. Neither homepage asset references temporary paths or imports room assets at runtime.

Final prompt: “Edit target: provided existing homepage train illustration. Create its CLOSED-EYE blink animation frame. Preserve the EXACT composition, camera, red wolf identity, head position, fur, relaxed slight smile, plain red bib, chair, mountains, window, camera, table and all colors. Change ONLY the visible red wolf eye from open to a naturally gently shut eyelid, like an ordinary relaxed blink. Do NOT lower or rotate head, do NOT change expression into sadness, do NOT modify eyebrows or mouth. Same full1672:941 landscape aspect ratio, same spatial registration; no crop, no zoom. This is an animation registration edit, not a new illustration. Keep all edges and lighting as unchanged as possible.”

The native SVG clip follows the homepage window/character silhouette; it is unrelated to the full carriage's window/blink masks. No poles, sway, hair or rail joints on the homepage. Captures `output/carriage/home-entry/{start,middle,turnaround,return,blink,mobile}.png`.

### 2026-11-07 performance derivatives

Approved full originals remain in curated/. Runtime props and atlas paper now use carriage-optimized/ from `node scripts/prepare-carriage-performance.mjs`: measured sprite total969,818→386,736bytes; atlas paper147,936→13,874bytes. Sizes preserve available native detail up to the fitted2560×1080/DPR2 display requirement. Existing silhouette SVG coordinates/scene geometry stay unchanged. No new AI artwork was generated.

Full-frame approved blink1670×942 is cropped losslessly at934,298/80×80 to a5,680byte patch. CSS maps its position/ellipse back to original58.3%/35.8% eye center exactly; source/provenance and all open/closed/tuft captures retain identity/expression. Recalibrate when character composition changes.

Initial requests are ordered: opening frame first, then every visible object/photo/atlas; later decorative assets follow full scene/map readiness, with failure recovery and motion/data-saving guards. The independent performance observer requires decoded visible imagery plus successful validated map data and exact pinIDs, not only a DOM count. Frozen-artifact content audits preserve36article bodies/97inlineURLs/11photorecords.
