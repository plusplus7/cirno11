# Tasks

## 1. Public data and geographic references

- [x] 1.1 Define typed experiment placement metadata and resolve post/photo references against published data; verify tests cover invalid coordinates, duplicate IDs, deleted targets, unpublished targets, and unmapped content remaining available.
- [x] 1.2 Curate initial placements using verified locations from existing content, retain only references and coordinates, and document curation in resources; verify every public point resolves to an existing article or photo and no narrative/body is duplicated.
- [x] 1.3 Expose experiment-only public data through the static generation pipeline; verify private content is absent and ordinary manifest/article formats remain compatible.

## 2. Experimental route and recovery

- [x] 2.1 Reserve `/lab/carriage` before the generic Lab detail matcher, add asynchronous loading and a static route document, and add home/Lab entry links; verify direct reload, existing route classification, and absence of owner-content ID collisions.
- [x] 2.2 Implement mobile detection with a small dismissible notice, `/blog` link, and explicit continuation; verify mobile classification/fallback cases and that scene assets are deferred until continuation on detected mobile access.
- [x] 2.3 Add an existing-blog return link and scene loading/failure recovery; verify a failed scene module or artwork cannot trap the visitor, and document the experimental route and desktop scope in resources/PRODUCT.md.

## 3. Scene artwork and motion

- [x] 3.1 Produce and inspect fixed-view carriage artwork with the authoritative red-wolf identity and opposite-seat side-window perspective, four recognizable containers, and separate window scenery; verify the delivered local assets support masking, seamless looping, and clear HTML labels without an attic or movement controls.
- [x] 3.2 Implement the shared scene/hotspot coordinate system and subtle horizontal/vertical sway; verify click alignment, no exposed layer edges, legible labels, and keyboard activation at multiple desktop sizes.
- [x] 3.3 Implement decorative motion pause for open workspaces, hidden documents, and reduced motion; verify all three states in-browser and record motion behavior/asset handling in resources.

## 4. Container workspaces

- [x] 4.1 Implement bookshelf shelves with newest books above older books, readable spine titles on the left, and the newest article initially displayed on the right; verify all published articles are selectable without intermediate categories.
- [x] 4.2 Reuse article payloads and rendering in a stable reader with canonical links and recovery; verify rapid selection does not show a stale article, failed fetch can retry, and representative long technical content stays contained.
- [x] 4.3 Implement the scrollable photo spread with date/location labels and existing original-image enlargement; verify all public photos appear, missing labels are not fabricated, and closing enlargement restores wall position/focus.
- [x] 4.4 Implement scattered titled cartridges using existing enabled Lab destinations; verify titles/hit areas are unobscured and page, internal, and external items follow their existing destinations without an insertion gate.
- [x] 4.5 Implement directly unfolded Mercator map and typed point activation using a licensed bundled basemap; verify known geographic placements, polar bounds, collocated targets, empty data, article reading, and photo enlargement without generated destination content.
- [x] 4.6 Integrate scene/workspace/reader/enlargement transitions, Escape behavior, focus restoration, and empty/error states; verify switching containers preserves valid selections and each container remains escapable, then document each view in resources/PRODUCT.md and its QA steps in resources/QA.md.

## 5. Integrated verification and delivery evidence

- [x] 5.1 Run `npm run check`, `npm test`, `npm run build:static`, and the existing `verifyRelease('./dist')` command; record fresh results and any actual environment blocker in implementation-evidence.md.
- [x] 5.2 Capture and inspect desktop scene and all container views, including animation boundaries, old-article shelves, photo labels/enlargement, cartridge readability, map accuracy, keyboard flow, and reduced motion; record screenshots and findings in implementation-evidence.md.
- [x] 5.3 Verify phone-sized mobile guidance and its existing-blog destination, regress ordinary home/blog/article/photos/Lab routes, and inspect network loading to prove scene scripts/media are not fetched on ordinary routes; record findings without requiring a mobile carriage redesign.

## Workflow follow-up

- Begin implementation only after leaving explore mode and applying this change.
- Production deployment, if later requested, follows resources/DEPLOY.md and the repository's SRE role instructions.
- Archive after implementation and required verification are complete; planning readiness alone does not complete this change.

## 6. Correct preview fidelity and character revision

- [x] 6.1 Add a lossless public-snapshot build path replacing the lossy preview conversion; verify tests retain exact article HTML, inline image counts/source URLs, and canonical-page output while leaving the tracked manifest and production content untouched.
- [x] 6.2 Restore current preview articles from original public payloads and verify an actual image-bearing article in the bookshelf and canonical route without replacing its body with a synthetic fixture; inspect loaded images and record any real upstream failure.
- [x] 6.3 Update character/asset documentation from the supplied image and PDF, regenerate the red-wolf side-window interior and transparent cutout, update hotspots/window geometry, and record inspected desktop screenshots.

## 7. Subtle character animation and rail-joint rhythm

- [x] 7.1 Revise only the red wolf's expression to a relaxed gentle smile while preserving upright window-facing posture, identity, plain bib and scene geometry; inspect the open-eye and closed-eye artwork.
- [x] 7.2 Add occasional local blinks and slight root-based tuft movement without whole-head movement or click interception; verify open/closed sampled frames, patch seams and unchanged scene geometry in browser captures.
- [x] 7.3 Add short periodic rail-joint jolts with idle gaps and aligned interior/hotspot transforms; verify cadence, settling and normal pointer interaction in a browser.
- [x] 7.4 Verify all new decorative layers pause during reading/hidden states and reduce to a normal open-eyed still image under reduced motion; rerun type/tests/build, release verification, content-image checks and record fresh evidence.


## 8. Object discovery and varied scenery

- [x] 8.1 Add persistent white contours and hover/focus-only name tags; verify idle, hover, keyboard activation, pointer click, art-failure labels and multiple desktop sizes.
- [x] 8.2 Add matching snow and sea artwork, a gradual lake/snow/sea loop and faster passing poles; inspect sampled scenes/transition coverage and clipping, verify pause/reduced motion and ordinary-route isolation.
- [x] 8.3 Document the current explicit map-reference mapping and admin editing boundary; run check/tests/build/release plus browser regression and record fresh evidence.


## 9. Withdraw contours and author content-curation skill

- [x] 9.1 Remove the rejected permanent contour geometry, preserve hover/focus labels and fallback, and verify the current scene and scenery regression.
- [x] 9.2 Write a discoverable repository-owned refresh-carriage skill and linked product/output contract for full-content grounding, recency allocation, inventory deltas, actual photographs and object-fitted hover hotspots; validate skill metadata/references and exercise a realistic dry-run scenario.
- [x] 9.3 Document current-runtime versus future-curation boundaries, record fresh tests/review evidence and verify the skill is discoverable without invoking scene generation or deployment.


## 10. Execute first content-curated carriage refresh

- [x] 10.1 Fetch a fresh consistent public snapshot, read all article bodies and inspect every photo, record fingerprints/grounding/full coverage and first-run inventory status.
- [x] 10.2 Add a typed validated scene manifest with published reference resolution and build/preview emission; first prove invalid geometry/IDs/actions/assets and unavailable-reference behavior with failing tests.
- [x] 10.3 Generate and inspect cohesive room/meaningful object assets, preserve real photo pixels, calibrate shared scene coordinates and alpha-derived hover contours; save prompts and final assets.
- [x] 10.4 Replace fixed category hotspots with scene-driven individual objects/collections and reuse original article/photo viewers; verify exact recent allocations, historical reachability, keyboard/focus, recovery, motion and lazy isolation in browser.
- [x] 10.5 Run check/tests/lossless build/release verification and real-content browser checks, request independent review, then accept inventory and document evidence/source/remaining boundaries.


## 11. Wall travel map and foreground character revision

- [x] 11.1 Add validated public-only manual trip JSON records and build integration; verify targetless visits survive, invalid/private data is handled, and nearby grouping retains titles/dates/targets.
- [x] 11.2 Generate/inspect closer upper-body character and expanded wall-display space; update blink/tuft registration and irregular actual-photo placement without losing existing content links.
- [x] 11.3 Add the visible wall map/red pins and full-map standalone-trip details; verify no-content trip interaction, direct article/photo behavior, shared coordinates and failure recovery.
- [x] 11.4 Update refresh-carriage skill and linked resources, run relevant tests/build/release/browser evidence and independent review, then update accepted scene/inventory.


## 12. Correct natural seat height

- [x] 12.1 Edit/inspect the character seat height against the owner reference, retain clear wall displays and content objects, and regenerate registered blink artwork.
- [x] 12.2 Recalibrate local motion masks/layout as needed, verify scene/direct content/motion in browser and update authoritative character/skill/artwork evidence.


## 13. Fullscreen app and physical material revision

- [x] 13.1 Add validated blog-return/prop assets and bounded surface-perspective metadata with failing validation tests; preserve public-only projection.
- [x] 13.2 Build fixed viewport scene and internally scrolling workspaces, replace page chrome with physical return/game/photo objects, verify resize/no-document-scroll/route exit and keyboard recovery.
- [x] 13.3 Restyle actual map geometry with period atlas materials/typography and ground tabletop props with shared perspective/alpha shadows; inspect hover alignment and multiple viewport captures.
- [x] 13.4 Update skill/resources, run targeted/full/release/browser verification and independent review, then update local accepted inventory/evidence.

## 14. Seam-free scenery, railway poles and owner map management

- [x] 14.1 Replace mirrored panorama joins with seam-free scenic motion and substantial trackside poles; inspect moving frames and verify pause/reduced motion.
- [x] 14.2 Add validated atomic owner map persistence and authenticated/CSRF-protected read/write APIs; integrate the same source into production and preview builds; prove invalid/private/deleted reference handling and persistence.
- [x] 14.3 Add an owner travel-map editor for coordinates, article/photo associations, standalone visits and visibility; verify add/edit/remove/save/reload/error behavior.
- [x] 14.4 Update refresh skill/resources, run checks/build/browser regressions and independent security review, record evidence before completion.

## 15. Homepage animated carriage entrance

- [x] 15.1 Preserve the existing homepage hero composition and produce a registered eye-blink frame plus a separately masked slow scenic pan; do not include poles or carriage shake.
- [x] 15.2 Turn the homepage picture into an accessible direct carriage link with hover/focus invitation, retain ordinary homepage content/navigation, respect reduced motion/hidden/offscreen pause, and keep full carriage code/data/assets deferred.
- [x] 15.3 Verify animation registration/window clipping, pointer/keyboard navigation and Back, desktop/mobile layout, recovery, lazy isolation and build budgets; update resources and record fresh evidence.

## 16. Perceptible homepage scenery and classical invitation

- [x] 16.1 Make homepage window movement visible in its first two seconds while retaining eased reversal and all pause/reduced-motion behavior; verify at actual desktop image scale.
- [x] 16.2 Restyle the hover/focus invitation with eighteenth/nineteenth-century-inspired serif lettering, measured spacing, paper and engraved-rule treatment; inspect desktop/mobile and run relevant checks.

## 17. Homepage window-mask registration repair

- [x] 17.1 Trace homepage glass/frame and wolf silhouette against original pixels; correct window clip without covering chin or lower rail, and remove the static glass strip below chin.
- [x] 17.2 Add source landmark regressions, inspect close-up moving phases, and run home interaction/build/release checks before completion.

## 18. Return ticket destination

- [x] 18.1 Make the in-scene “回到博客” ticket return to `/` (the blog homepage), verify the home heading and restored ordinary scrolling, and update its documented action.
