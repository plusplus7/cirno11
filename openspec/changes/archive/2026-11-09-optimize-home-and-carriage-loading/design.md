# Design

## Context

See proposal.md for scope. The baseline is the deployed `20261106-carriage-095200-dirty` feature, including the still-unarchived carriage change. Keep that change intact; this change owns performance refinements and their production rollout.

Read-only captures under `output/performance/20261107/` show three cold runs per route: home ~22.144 MB/13 requests, room ~2.720 MB/40 requests, no observed >50ms JS long tasks. Home LCP ranges2.6–22.9s; room16.3–26.2s. The network also had connection outliers, so public seconds are diagnostic, not a stable acceptance benchmark. A separate simulated-4G home run BLOCKED the cover as an exploratory counterfactual; it is not an optimized production result. SPA LCP stops updating after interaction, so click-to-room needs explicit visual readiness markers.

Current pipelines: full original article covers are used by both client and prerendered article renderer; hero discovery follows React bootstrap; room imports an entry then a scene module; hidden later landscapes and a full-frame blink load immediately. Production already has gzip and immutable `/static/` caching. Direct ALPN and browser traces negotiate HTTP/1.1. Generated hash-named images lack explicit cache headers. The prior SRE could not execute passwordless sudo/nginx reload.

## Goals / Non-Goals

**Goals:** Reduce bytes and critical request depth; make the existing illustration visible sooner; preserve all public content, true photo pixels, frame/eye registration and owner workflows; deliver the verified optimization through SRE, including HTTP/2/cache configuration.

**Non-Goals:** Framework migration, DNS/CDN relocation, new paid dependencies, rewriting article bodies/media, changing navigation/art direction, or altering the original upload and Azure-photo security contracts. Public timing improvements must be measured, not inferred from smaller files alone.

## Decisions

### 1. Add presentation derivatives without replacing source cover references

Keep source `cover` URLs and original signed query semantics. Add optional generated responsive cover metadata for public home, archive cards and article headers, and use the same presentation URLs in client and prerendered HTML to avoid an original being downloaded before replacement. Produce content-addressed variants (initially480/960/1440 where source size permits), using the existing image pipeline. The selected960px modern cover must fit120KB; largest modern variant <=250KB. Missing/invalid optional covers retain a stable omitted/unavailable presentation rather than silently falling back to a huge original.

Fetch only public HTTPS sources or safely resolved local media. Reuse applicable existing Azure validation/download safeguards; other remote sources need validated public destinations across DNS resolution and redirects, bounded timeout/bytes/pixels, normal TLS, and redacted credential/query diagnostics. Restrict local paths to configured media roots. Cache reusable originals/derivatives privately and publish only currently public referenced derivatives. Do not fetch arbitrary HTTP/private addresses. A derivative error is an explicit redacted optional-cover warning; it must not expose private data or trigger a browser original fallback. Existing required-photography build failures retain their current semantics.

Alternatives: browser resizing or merely adding lazy loading still transfers the21.8MB cover; globally rewriting Markdown would damage source fidelity. Neither solves the intended presentation boundary.

### 2. Discover only critical images early

Use route-aware responsive preload/priority information from the build's actual hashed asset output: homepage hero in the `/` HTML; on direct `/lab/carriage`, a lightweight device guard starts opening-image/data/code requests together BEFORE the full scene renderer. Do not add unconditional room-image HTML hints that bypass phone guidance. Match preload URLs, `imagesrcset`/`imagesizes`, rendered selection and CORS mode so one image is downloaded once. Keep low-priority/offscreen assets out of route hints. Static homepage first-screen markup may be added if needed to reach the benchmark, with no duplicate interactive subtree or layout shift; its absence is not an excuse to miss the target. Preserve static article HTML/body/heading behavior.

Remove the unnecessary serial entry-to-scene discovery delay on desktop through coordinated route loading; retain mobile guidance before heavy artwork. Loading/error return routes and retry must still work, including transient chunk failures. Global eager imports would burden ordinary pages, so route-aware loading is retained.

### 3. Stage the carriage by visible need

Critical phase has two ordered subphases: decode/paint the interior and first lake first, then initiate all initially visible prop/photo/atlas transfers. Tiny public metadata may load concurrently; hidden workspaces must not eagerly fetch atlas images. All25 visible objects still count in the critical byte budget and full-readiness timing. Candidate-v1 evidence showed fetchPriority alone was insufficient: props began at1.8s and delayed interior paint to7.4s. This explicit request-initiation boundary is required to satisfy first-frame timing without hiding content from full acceptance. Decorative phase: registered cropped eye patch, then snow/sea only after the opening scene is ready, with sufficient lead time before their visible transition. Hidden/reduced-motion/data-saving states suppress unnecessary later requests; late/failed landscape loads keep the current opaque scenery instead of flashing blank or exposing failed artwork.

Crop/optimize the existing full-frame blink to its actual eye region with matching source coordinates and feathered edges. Generate appropriately sized prop/texture variants based on maximum displayed size/DPR; keep alpha geometry, hit regions, contact shadows and hover outlines aligned. Do not bake real photo content/map pins into an image or lower resolution indiscriminately. A sprite atlas is optional only if measurement justifies it, not a prerequisite.

### 4. Prefetch only on deliberate intent

After an entrance hover dwell of150ms or keyboard focus, prefetch at most the entry/scene code and opening visual dependencies, with deduplication shared by actual navigation. No prefetch at initial homepage load or merely because its illustration is visible. Skip speculative loading for `saveData`, known2g/slow-2g and mobile guidance users; unsupported connection APIs do not block normal links. Failures do not poison later retries. Original modifier-click, keyboard and navigation behavior remain intact.

This explicitly refines the previous no-room-on-home invariant: no room resources before intent; bounded critical prefetch is allowed after intent. Update previous browser assertions/resources/refresh-carriage guidance accordingly rather than weakening isolation checks wholesale.

### 5. Use explicit transport/cache policy

SRE enables HTTP/2 on the existing HTTPS virtual host and verifies ALPN `h2` plus browser HTTP/2 delivery, preserving HTTP/1.1 compatibility. Back up the actual nginx configuration; validate and reload only with real privileges. Existing gzip stays enabled with correct variant handling. Hash-addressed generated covers/home/carriage photos get the existing long-lived immutable policy. HTML and stable-name manifests/release data must revalidate so deployment and withdrawal cannot leave fresh stale HTML/data; owner APIs/session responses must not become publicly cached. Stable mutable media uses a bounded policy/revalidation, not immutable caching. Prior cached copies can outlive new headers until expiration; record this rollout limitation.

Do not assume a checked-in nginx example is production configuration. Missing sudo/operator support is a hard deployment dependency for this part, not permission to skip it or claim success. DNS/CDN changes remain separate.

### 6. Reproducible budgets and timing gates

Use production bundles with fixed published content/media,1440x900/DPR1, Chrome version recorded, a new context per cold sample, and five samples per path. Controlled profile:150ms added RTT,200,000 bytes/s download,93,750 bytes/s upload,4x CPU, against a repeatable local/staging origin with all content bytes available. Re-run the captured baseline artifact and candidate under the same profile. Do not use dev bundles, block images, remove content or rely on warm cache to pass cold gates. Check390px and high-DPR presentation separately for visual/functional regressions.

| Gate | Acceptance |
|---|---|
| Home cold no-scroll transfer, no room intent | <=600,000 encoded body bytes across all requests through network idle after visible/deferred-nearby content has settled |
| Selected960px modern article cover | <=120,000 bytes; no original cover request on home/list/header render |
| Room critical dependency set | <=1,800,000 encoded body bytes including bootstrap, first frame, scene/map data and ALL initially visible props/photos; exclude only later decorative states |
| Initial JS | Existing <=270,000 raw-byte release gate retained |
| Controlled home LCP, median5 cold | <=2.5s |
| Controlled room first frame, median5 cold | <=3.5s, interior and first landscape decoded/painted |
| Controlled homepage click to first frame, median5 | <=3.5s from actual activation; no waiting for network idle before clicking |
| Controlled full initial room presentation, median5 | <=12s with all initially visible images decoded and controls usable |
| Visual stability | CLS<=0.1, no source-mask/frame/eye or hotspot drift |

Count SVG image/CSS background requests and cross-origin transfers through browser network instrumentation; do not infer zero bytes from cross-origin Resource Timing restrictions. Warm reload must reuse eligible cached assets. Public post-deploy five-sample cold/warm/entry results are required with region/network recorded; public absolute latency is not falsely treated as controlled proof. If targets fail, investigate/update the proposal with evidence before proceeding, not silently widen gates. Repeatable failure blocks completion.

## Risks / Trade-offs

- [New build-time remote cover fetch] → bounded, validated destinations and private caching; original URLs/query credentials never appear in logs or filenames.
- [Deferral causes blank transition or missing visual objects] → keep first opaque scene, pre-load before transition and explicitly test slow/failure paths; all visible objects count in the critical budget.
- [Eye crop or resize reintroduces peeling/sticker effects] → source-coordinate landmark and enlarged frame comparisons plus real photo/atlas/hotspot regression.
- [Intent prefetch competes with the homepage] → intent dwell, critical-only cap, connection guards and deduplication; initial-home isolation remains mandatory.
- [New headers cause stale/private content exposure] → immutable only for public content-addressed files, mandatory revalidation on stable data, no owner-response public caching. Withdrawn media handling retains existing public-generation cleanup.
- [HTTP/2 cannot be configured with current privileges] → SRE identifies the exact missing privilege before cutover and obtains operator execution; keep the release task blocked until verified or the user explicitly changes scope.
- [Production network variance] → controlled budgets plus repeated public comparison, not a promised worldwide loading time.

## Migration Plan

1. Establish the repeatable baseline and tests before product changes. SRE can do read-only production preflight concurrently with implementation, following repository authority rules; no production mutation during proposal creation.
2. Implement/test derivatives, discovery, staging and intent behavior; run existing content/scene/owner regressions and independent architecture/security review. Update QA, engineering, artwork/curation guidance and refresh skill to preserve the new contracts.
3. SRE stages complete source/toolchain from the actual production content source, retains `.env`, media, absolute owner-map path, loopback API and publish state, and compares published identities/bodies/inline image references and photo metadata with the current release. Rebuild candidate; do not deploy frozen performance fixtures.
4. Back up static/application/nginx/publish state; validate candidate API on a loopback side port and check auth/CSRF/map reads without adding fake production content. Activation/rollback must first establish the reviewed nginx503 API maintenance guard, drain upstream requests, confirm the prior API is stopped via SIGSTOP and has no pending publish, then take persisted-state snapshots and mutate pointers/state. Resume/abort on a pending job; never overwrite a concurrently accepted publish. Keep ingress guarded on failed recovery and reopen only after direct API health. Validate HTTP/2/cache config and ensure an available rollback operator before cutover.
5. Dedicated SRE activates immutable verified output and necessary application/config changes, restarts/reloads through available supervised/privileged mechanisms, then checks routes/API/media/protocol/headers. Owner approval for any future production operation is evaluated from the active session; proposal creation alone is not production execution.
6. Main agent runs independent public browser/performance acceptance. Failed safety/functionality/transport acceptance triggers SRE rollback of relevant app/static/config/state. Preserve secrets, media and owner map. Record active release, exact operation summary, configuration confirmation, measurements, rollback paths and any actual blocker. Do not mark deployment complete from successful upload alone.

## Public verification discovery: visible-object recovery

Public verification exposed a recovery gap distinct from the unclassified transport cause: a failed prop decode is swallowed and never reruns while the readiness boolean remains true; failed SVG image nodes disappear. Add explicit failed initial-art state and a retry control that remounts visible object images, clears failed decode promises and reruns independent full readiness. Keep failed SVG image URLs available to readiness checks so missing art cannot falsely count as complete. Preserve all content controls and physical home exit during failure. Do not retry indefinitely or erase failed public samples. Verify a blocked prop remains incomplete, then restores all25objects/10pins after user retry without reloading the page. This is a material recovery clarification, not a change to content or performance budgets.
