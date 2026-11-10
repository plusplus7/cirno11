# Tasks

## 1. Repeatable baseline and deployment feasibility

- [x] 1.1 Add a repeatable production-build profiling harness for five cold/warm/direct/SPA runs under the design's fixed desktop/network/CPU profile; verify baseline body bytes, request chains, LCP versus SPA visual-readiness markers and redacted output against the existing read-only captures, without blocking content to pass.
- [x] 1.2 Ask dedicated SRE for read-only preflight of actual nginx HTTP/2 support, cache rules, validate/reload privileges, service supervision, active release and persistent data paths; deliver a concrete operation/rollback plan and identify any required operator access before cutover.
- [x] 1.3 Document exact benchmark invocation, pinned content/media source, environment and budgets in QA resources; verify another run reproduces the baseline within explained variance and that reports do not contain URL credentials.

## 2. Responsive article covers

- [x] 2.1 Write failing tests for source retention, bounded responsive derivative metadata, unsafe destination/redirect/path rejection, timeout/size/pixel limits, credential redaction and public-only cleanup; implement the minimal safe cached cover preparation and verify the tests.
- [x] 2.2 Connect both production and lossless-preview generation to the same presentation pipeline; verify stable hashed outputs, correct invalidation when bytes change, signed-URL rotation handling and unavailable optional-cover warnings without altering source body/media.
- [x] 2.3 Update home/list/article client rendering and prerendered article cover HTML together; verify selected variants, no duplicate initial original download, zero original-cover requests, preserved optional-cover fallback and120KB/250KB variant budgets.
- [x] 2.4 Document cover source versus display metadata, caching, failure/withdrawal behavior and validation commands in engineering/QA resources; run the home transfer check and confirm the21.8MB original request is gone while the cover still displays.

## 3. Critical discovery and intent-gated entry

- [x] 3.1 Write failing browser/build checks for early route-specific image discovery, matching responsive hints and no duplicate transfer; implement homepage hints and desktop-guarded parallel room image/code/data loading, verifying phone guidance still defers heavy artwork.
- [x] 3.2 Write separate before-intent and after-intent network assertions; implement150ms hover-dwell/focus critical prefetch with deduplication, mobile/save-data/slow-network guards and recoverable failure, verifying modified-click/keyboard/Back/direct reload behavior.
- [x] 3.3 Verify transient lazy-chunk failure followed by restored connectivity can retry successfully, and that ordinary home/article/photos routes do not fetch room resources without intent; maintain the initial-JS release budget.
- [x] 3.4 Update QA, carriage resources and refresh-carriage skill with the explicit intent exception and critical-discovery/mobile boundary; verify documentation matches actual request initiators and the updated isolation tests remain strict.

## 4. Carriage artwork staging and right-sizing

- [x] 4.1 Create the registered cropped eye asset from approved artwork and add source-coordinate checks; verify open/closed frames at enlarged scale with no expression change, peeling seam or full-frame blink request.
- [x] 4.2 Write failing lifecycle/network tests and stage snow/sea and other decorative requests after opening readiness with transition lead time; verify delayed/failed fetches retain opaque scenery and hidden/reduced-motion/data-saving states avoid unnecessary transfers.
- [x] 4.3 Right-size visible props and map-paper textures for actual display/DPR needs while keeping genuine photo pixels and source references; verify alpha contours, contact shadows, tabletop perspective and precise pointer/focus targets at multiple sizes.
- [x] 4.4 Verify the full critical dependency set includes every initially visible object/photo and fits1.8MB, all images decode, no current content item is hidden to satisfy the budget, and the first scene is prioritized over inactive landscapes.
- [x] 4.5 Update artwork provenance/asset sizing and refresh guidance; inspect homepage and room masks, blink, scenery continuity, atlas pins, historical reachability and physical exit to `/` using fresh browser captures.

## 5. Hosting configuration and integrated acceptance

- [x] 5.1 Have SRE prepare a backed-up nginx HTTP/2 and resource-specific caching change, including HTML/data revalidation, hashed generated assets, bounded mutable media, private API policies and preserved gzip/upload/proxy behavior; verify config syntax and a real authorized validate/reload path, or explicitly block this task.
- [x] 5.2 Add targeted response-header/protocol and release-budget verification and document deployment/cache behavior; verify h2 negotiation, HTTP/1.1 compatibility, cache reuse/revalidation, no owner-response public caching and no duplicate preload transfers in staging.
- [x] 5.3 Run `npm run check`, all tests, actual production build/preview as appropriate, release verification, and the five-run controlled benchmark; verify all numeric gates in design.md and diagnose any failures before marking acceptance complete.
- [x] 5.4 Request independent architecture/security/performance review, resolve important findings and rerun affected checks; verify safe remote-cover fetching, intent lifecycle, deferred failures, cache privacy, source fidelity and unchanged public/admin/scene behavior.

## 6. SRE production deployment and public verification

- [x] 6.1 Have dedicated SRE stage the full application/toolchain and build from actual configured production content; compare identities, article HTML/inline images and photo metadata to the active release, preserve env/media/owner-map/publish state, verify candidate API on loopback and record any legitimate intervening content updates.
- [x] 6.2 Back up previous app/static/nginx/publish state, verify rollback operations and operational privileges, then activate the verified immutable release/application and apply/reload HTTP/2/cache configuration through authorized mechanisms; verify active pointer, service, loopback binding and no leftover staging listener.
- [x] 6.3 Verify public routes/current assets/media, actual ALPN/browser h2 and cache headers, session/auth/CSRF and read-only owner map through public HTTPS without creating production fixtures; roll back affected components if safety/functionality/transport acceptance fails.
- [x] 6.4 Independently run public homepage/entry/return/phone/retry/five-aspect scene regressions and five-sample cold/warm/direct/SPA performance comparisons; verify preserved visuals/content and record public variance separately from controlled budget results.
- [x] 6.5 Deliver the production deployment record with exact command summary, active/rollback targets, before/after measurements, confirmed hosting configuration and any unresolved blockers; update DEPLOY/QA links and mark this change complete only when both optimization and verified production rollout are complete.

## Workflow follow-up

- Implementation and verified production rollout completed2026-11-08; active release `20261108-loading-recovery-002412-dirty`. Keep this change unarchived until explicitly archived.
- If required hosting privilege is unavailable, retain the relevant tasks as blocked and obtain the needed operator action; do not silently drop HTTP/2 or mark a frontend-only deployment as complete.
- Archive only after implementation review, performance gates and production acceptance are all verified. Coordinate eventual archiving with the deployed, still-unarchived carriage baseline rather than duplicating or losing its requirements.

## Public acceptance hold (2026-11-08)

Tasks6.4/6.5 remain unchecked: the application and reviewed hosting configuration are live, but actual public sampling retained an incomplete SPA asset transfer and the grouped public save-data/2g check repeatedly failed to reach full readiness within90s. Core home/entry/return/mobile, five scene aspect ratios, content/map and opening-failure recovery regressions passed on subsequent public runs. Origin logs show no observed404/unexpected5xx or nginx errors, but incomplete200 bodies do not establish a cause; transport, cancellation and client behavior remain unclassified. Local controlled gates and source integrity are verified. Do not replace failed samples or call final public acceptance complete. See implementation-evidence.md and resources/DEPLOY_2026-11-07_LOADING.md.

## 7. Public-discovered artwork recovery gap

- [x] 7.1 Reproduce an initial prop transfer failure with a failing browser test; add explicit failed initial-art state and retry/remount while retaining content access and strict full readiness; verify restoration without page reload.
- [x] 7.2 Review the recovery correction, run targeted and controlled acceptance checks, have SRE deploy the verified correction, and repeat public browser/performance acceptance while preserving previous failed attempts.

The7.1 mounted-state recovery gap is now fixed and independently reviewed, including successful photo fallback; local typecheck/build/292tests and targeted recovery pass. The preceding public hold describes the first release's evidence, not an immutable external blocker. Task7.2 is in progress: new controlled acceptance and guarded SRE correction deployment must finish before final6.4/6.5 acceptance.

## Final correction acceptance (2026-11-08)

The public hold above was superseded after the verified recovery correction was deployed. Exclusive publicV2 sampling completed all25observations (five each home cold/warm, room direct cold/warm and SPA), all public quality gates true, no failed requests and exact payload accounting; actual protocols allh2. Main independently verified new-release home/entry/Back/mobile, five fullscreen ratios/internal readers/physical home exit, both opening-art retries, prop retry, real-photo fallback and held-map guards. Public saveData/2g/mobile checks passed; an additional deferred-snow fault case could not reach its injection step within90s and is retained as an unverified extra public check, with the complete local policy regression passing. Public timings remain observational and include a94.4s long-tail full-room sample. Strict timing gates passed in controlledv6b; no public attempt was replaced or hidden. Deployment record6.5 is complete: exact source/operation/config hashes, actual commands, active and rollback paths, controlled/public comparisons and retained limitations are recorded in `resources/DEPLOY_2026-11-08_LOADING_RECOVERY.md`.

Final27/27tasks verified complete. Fresh final `npm run check`, all26testfiles/292tests, `git diff --check` and strict OpenSpec validation pass. No requested hosting/deployment action remains blocked; no commit/push/archive was performed.
