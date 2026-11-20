# static-publish-deploy Specification

## Purpose
Define generation, verification and reversible activation of immutable public releases while protecting drafts, media and the previously active site.

## Requirements

### Requirement: Build-time public generation
The system SHALL generate public blog, photography, Lab, editorial-home data, responsive presentation imagery, and static published-article documents at build time from the validated content store.
Before generating public data, the build SHALL ensure every published Azure-backed photo has a valid, unexpired original reference and an available deterministic local WebP thumbnail.

#### Scenario: Public build runs
- **WHEN** a public site build runs
- **THEN** the generated output includes public pages for published blog posts, photography entries, and Lab entries; a deterministic editorial-home model; responsive designated imagery; and semantic article route documents containing sanitized published bodies

#### Scenario: Azure photo thumbnail already exists
- **WHEN** static generation checks a published Azure-backed photo whose expected local WebP exists and whose source blob is unchanged
- **THEN** thumbnail preparation reuses the WebP without downloading or storing the Azure original for that step

#### Scenario: Azure photo thumbnail is missing
- **WHEN** static generation checks a published Azure-backed photo whose expected local WebP does not exist
- **THEN** the build reads the Azure original, atomically writes a regenerated WebP thumbnail, and continues only after the thumbnail is complete

#### Scenario: Azure photo thumbnail cannot be recovered
- **WHEN** the SAS is expired or invalid, the Azure original cannot be read within the configured safety limits, or thumbnail generation fails
- **THEN** the public build fails before a new release is activated and identifies the affected photo using redacted source context

#### Scenario: Generated contracts are invalid
- **WHEN** headings, reading statistics, home selections, responsive image references, or article route content fail validation
- **THEN** the build fails before an immutable release is activated

### Requirement: Draft exclusion from public builds
The system MUST exclude unpublished blog drafts from generated public pages.

#### Scenario: Build encounters draft post
- **WHEN** the build reads a blog post with `published` set to false
- **THEN** the generated public output does not include a public route or listing entry for that post

### Requirement: Nginx static hosting
The system SHALL be deployable behind nginx with public static assets served directly over verified HTTP/2-compatible HTTPS and backend APIs proxied to loopback Express, including admin multipart photo uploads within the configured upload size limit. HTTP/1.1 compatibility SHALL remain available.

#### Scenario: Visitor requests public page
- **WHEN** nginx receives a request for a public route
- **THEN** nginx serves the generated static frontend asset or SPA fallback

#### Scenario: Admin API request is received
- **WHEN** nginx receives a request for an admin API route
- **THEN** nginx proxies the request to the Express backend

#### Scenario: Admin uploads large photo through nginx
- **WHEN** nginx receives an authenticated admin multipart photo upload within the documented upload size limit
- **THEN** nginx proxies the request to Express without returning `413 Request Entity Too Large`

#### Scenario: Client negotiates transport
- **WHEN** a capable client connects to the production HTTPS virtual host with HTTP/2 offered
- **THEN** ALPN selects `h2` and public browser requests use HTTP/2
- **AND** legacy HTTP/1.1 clients remain supported

### Requirement: Immutable release output
The system SHALL publish generated static files into immutable release directories and record a verified manifest for each successful release.

#### Scenario: Build succeeds
- **WHEN** a public build and extended verification complete successfully
- **THEN** the system writes a new immutable release with its verification and discovery metadata

### Requirement: Atomic release activation
The system SHALL activate a new or rolled-back public release only after extended functional, content-integrity and applicable performance verification succeeds. Production activation SHALL preserve recoverable previous application, static output, publish state and changed hosting configuration.

#### Scenario: Verified release is activated
- **WHEN** a new release passes shell, route, payload, asset, discovery artifact, and draft-exclusion checks
- **THEN** the system atomically switches the active release pointer and records the active identifier

#### Scenario: Build fails
- **WHEN** build or extended verification fails
- **THEN** the system keeps serving the previous active release and persists the failure and bounded diagnostic log

#### Scenario: Post-deploy safety or functionality fails
- **WHEN** production verification finds broken public/admin behavior, content loss or unsafe transport/cache configuration
- **THEN** SRE restores the affected prior application/static/configuration/state and rechecks public routes and API health
- **AND** production secrets, content, media and owner map are preserved

### Requirement: Admin publishing status
The system SHALL expose current and recent publish status, bounded logs, release history, and rollback results to authenticated owner clients.
A verified activated release SHALL be durably reported as succeeded before non-critical retention cleanup. Cleanup failures SHALL be reported as warnings without changing that successful result. A second publish SHALL NOT start until the previous operation, including housekeeping, has finished.

#### Scenario: Owner checks publish result
- **WHEN** the owner triggers, polls, or reviews a publish operation
- **THEN** the system reports pending, succeeded, or failed state with timestamps and safe diagnostic details

#### Scenario: Old release deletion fails after activation
- **WHEN** activation succeeds but an old release cannot be deleted
- **THEN** the active verified release and succeeded result remain persisted
- **AND** a warning identifies the failed cleanup and its record remains available for retry

#### Scenario: Cleanup partially succeeds
- **WHEN** some excess releases are removed but another removal fails
- **THEN** only successfully removed records disappear from release history
- **AND** current and protected releases are not removed

#### Scenario: Owner starts again while cleanup is pending
- **WHEN** the previous result is succeeded but its retention work has not completed
- **THEN** the system returns the existing operation without starting a concurrent build

### Requirement: Resource-specific public caching
Public content-addressed assets SHALL use long-lived immutable caching, including generated cover/home/carriage images. HTML and stable-name public manifests/data SHALL revalidate. Stable mutable media SHALL use bounded caching or revalidation. Owner/session/API responses MUST NOT be publicly cached. Existing text compression SHALL be preserved with correct variant handling.

#### Scenario: Hashed public image is reused
- **WHEN** a browser revisits an unchanged content-addressed generated image
- **THEN** the response permits long-lived immutable reuse without refetching the image body

#### Scenario: A new release changes stable documents
- **WHEN** a visitor loads HTML or stable-name manifest/data after activation
- **THEN** the cache policy requires freshness validation instead of serving a long-lived fresh old release
- **AND** changed media with a stable URL is not given an immutable policy

#### Scenario: Owner accesses management APIs
- **WHEN** a session or owner API response is returned through the public proxy
- **THEN** its cache policy prevents public/shared caching and does not weaken authentication, CSRF or trusted-origin controls

### Requirement: SRE-owned verified performance rollout
A dedicated SRE SHALL stage and deploy the optimization from the real production content source after local acceptance. Completion SHALL require verified production protocol/headers, public browser/performance checks, content equivalence and an actionable rollback record. An unfulfilled hosting privilege dependency SHALL remain explicitly blocked.

#### Scenario: Deployment candidate is prepared
- **WHEN** SRE prepares the new application and static release
- **THEN** it uses actual configured production content rather than frozen benchmark fixtures, verifies the candidate and loopback API, and preserves persistent owner configuration/media/map data
- **AND** article identities/bodies/inline image references and photo metadata are compared with the active version, with legitimate source changes explicitly accounted for

#### Scenario: Hosting changes lack operational privilege
- **WHEN** the account cannot validate/reload the required nginx HTTP/2/cache configuration
- **THEN** SRE identifies the missing privilege and required operator action before cutover
- **AND** the hosting/deployment tasks remain incomplete rather than claiming the entire optimization is live

#### Scenario: Release is accepted publicly
- **WHEN** the new release and hosting configuration are active
- **THEN** public homepage, archive, photos, Lab, carriage, admin entry, media and authenticated map reads work; anonymous map reads remain rejected
- **AND** independent browser checks verify home motion/entry/return, five carriage aspect ratios, phone guidance and recovery
- **AND** before/after cold/warm/direct/SPA performance samples, active release, executed operation summary, cache/protocol evidence and complete rollback paths are recorded

### Requirement: Guarded operator publishing repair
A privileged publishing repair SHALL check for pending publication and unexpected source/state/path changes before mutation, back up affected state, constrain ownership repair to validated static-release trees, and offer guarded recovery. It SHALL preserve current public output, content, media, private configuration, caches and unrelated services. Execution SHALL be left to the owner when the owner elects to run sudo.

#### Scenario: Repair bundle is delivered
- **WHEN** the owner elects to execute privileged repair themselves
- **THEN** the agent delivers a reviewable checked script and exact execution command without running its production-changing actions

#### Scenario: Production changed or an unsafe path is encountered
- **WHEN** a publish is pending, protected state drifted or a target escapes the intended regular-file release tree
- **THEN** repair refuses to mutate production and reports the guard failure

### Requirement: Durable publish job record
The publish service SHALL persist job identity, state, timestamps, release association, and bounded log location atomically so status remains available after UI reload and API process restart.

#### Scenario: API restarts after a completed publish
- **WHEN** the owner requests publish status after restart
- **THEN** the API returns the persisted terminal job result and associated release

### Requirement: Release history
The system SHALL maintain a bounded history of verified immutable releases and identify the currently active release.

#### Scenario: Owner lists releases
- **WHEN** the owner requests release history
- **THEN** the API returns recent verified releases, creation times, and active status without exposing arbitrary filesystem paths

### Requirement: Owner rollback
The system SHALL allow the owner to atomically reactivate an eligible previously verified release without rebuilding content.

#### Scenario: Rollback succeeds
- **WHEN** the owner confirms an eligible target release
- **THEN** the active release pointer switches atomically and the rollback is recorded

#### Scenario: Rollback target is invalid
- **WHEN** the requested release is missing, unverified, or outside managed release history
- **THEN** the active release remains unchanged and the API rejects the request

### Requirement: Release retention
The publish service SHALL remove obsolete releases according to configured retention while preserving the active release, rollback safety, and any pending release.

#### Scenario: Retention runs after publication
- **WHEN** verified release count exceeds the configured limit
- **THEN** only eligible oldest releases are removed and the active release remains intact

### Requirement: Pre-rendered published article document
Each generated published-article route document SHALL contain semantic metadata and the sanitized article body before client JavaScript executes.

#### Scenario: Static article route is inspected
- **WHEN** verification reads a generated route document for a published post
- **THEN** the document contains the post title, public metadata, stable heading IDs, sanitized body content, and a progressive-enhancement marker

#### Scenario: Article contains unsafe source markup
- **WHEN** source Markdown contains markup excluded by the approved sanitizer
- **THEN** neither the static route document nor the partitioned article payload contains the excluded markup

#### Scenario: Draft route is inspected
- **WHEN** verification searches generated route documents and assets for an unpublished post
- **THEN** no route document, fallback body, manifest entry, search entry, home entry, or article payload exposes the draft

### Requirement: Static article enhancement handoff
The client SHALL preserve the pre-rendered article until interactive content is ready and SHALL replace it atomically without leaving duplicate readable content.

#### Scenario: Article payload loads successfully
- **WHEN** the interactive article has rendered from the matching partitioned payload
- **THEN** the pre-rendered container is removed and exactly one readable article remains

#### Scenario: Article payload fails to load
- **WHEN** the partitioned payload is missing or unreadable
- **THEN** the pre-rendered article remains visible and the visitor receives recovery navigation

### Requirement: Public bundle boundary verification
Release verification SHALL confirm that owner-only workspace modules are emitted asynchronously and are absent from the initial public dependency graph.

#### Scenario: Clean production build completes
- **WHEN** verification analyzes the emitted entrypoints and chunks
- **THEN** public initial assets exclude owner editor and release-management modules while the admin route remains loadable

### Requirement: Responsive image output verification
Release verification SHALL validate designated responsive image derivatives, intrinsic metadata, references, and performance budgets before activation.

#### Scenario: Responsive derivatives are generated
- **WHEN** a production build processes a designated source image
- **THEN** expected versioned widths and formats exist, generated markup references existing files, and dimensions match the metadata

#### Scenario: Image or bundle budget regresses
- **WHEN** a required derivative is missing, a reference is broken, or an accepted public transfer budget is exceeded
- **THEN** verification fails and the active immutable release remains unchanged
