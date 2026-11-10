# static-publish-deploy Specification

## Purpose
Define generation, verification and reversible activation of immutable public releases while protecting drafts, media and the previously active site.

## Requirements

### Requirement: Build-time public generation
The system SHALL generate public blog, photography, and lab pages at build time from the content store.

#### Scenario: Public build runs
- **WHEN** a public site build runs
- **THEN** the generated output includes public pages for published blog posts, photography entries, and lab entries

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
The system SHALL publish generated static files into immutable release directories.

#### Scenario: Build succeeds
- **WHEN** a public build completes successfully
- **THEN** the system writes the generated output to a new release directory

### Requirement: Atomic release activation
The system SHALL activate a new public release only after functional, content-integrity and applicable performance verification succeeds. Production activation SHALL preserve recoverable previous application, static output, publish state and changed hosting configuration.

#### Scenario: Verified release is activated
- **WHEN** a new release passes verification
- **THEN** the system switches the active release pointer to the new release

#### Scenario: Build fails
- **WHEN** a public build fails or verification fails
- **THEN** the system keeps serving the previously active release

#### Scenario: Post-deploy safety or functionality fails
- **WHEN** production verification finds broken public/admin behavior, content loss or unsafe transport/cache configuration
- **THEN** SRE restores the affected prior application/static/configuration/state and rechecks public routes and API health
- **AND** production secrets, content, media and owner map are preserved

### Requirement: Admin publishing status
The system SHALL expose publish status to the admin UI.

#### Scenario: Owner checks publish result
- **WHEN** the owner triggers or reviews a publish operation
- **THEN** the system reports whether the build is pending, succeeded, or failed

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
