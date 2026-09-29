## 1. Preview Baseline and Shared Contracts

- [x] 1.1 Confirm the working branch is `preview`, inventory the carried uncommitted changes, and record a passing `npm run check` and `npm test` baseline without discarding unrelated work
- [x] 1.2 Add shared runtime schemas and structured validation errors for posts, photos, Lab items, friend links, About content, generated manifests, and publish requests
- [x] 1.3 Add content-integrity utilities for canonical dates, normalized safe slugs, unique post identities, unique managed IDs, external URLs, and internal routes
- [x] 1.4 Apply shared validation to local and GitHub reads/writes and add path-aware failure tests for malformed stored documents
- [ ] 1.5 Audit the current source archive with the new validator and correct the malformed 2021 post date through source content rather than generated output

## 2. Partitioned Public Data and Discovery Generation

- [x] 2.1 Introduce a versioned public manifest with post summaries and no full article HTML, preserving photos, Lab pages, friend links, About content, and generated timestamps
- [x] 2.2 Generate one validated public article payload per published slug and update the static build to exclude every draft payload
- [x] 2.3 Generate deterministic year/month archive buckets plus previous, next, and bounded related-post references
- [x] 2.4 Generate a compact versioned search index with normalized title, tags, summary, date, and capped plain body text
- [x] 2.5 Generate canonical `sitemap.xml`, `robots.txt`, and Atom or RSS artifacts from `PUBLIC_BASE_URL`
- [x] 2.6 Add build tests for manifest versioning, split payloads, search ranking inputs, archive grouping, related ordering, canonical URLs, and complete draft exclusion

## 3. Public Client Discovery Experience

- [x] 3.1 Refactor the public client to load the manifest separately from article payloads and add deliberate article loading and failure states
- [x] 3.2 Add weighted archive search with lazy index loading, excerpts, no-results handling, and clear-query behavior
- [x] 3.3 Add year/month archive controls and synchronize search, tag, year, and month state with query parameters and browser history
- [x] 3.4 Add previous, next, and related-post navigation to article detail pages using generated references
- [x] 3.5 Add explicit unknown-route and missing-article not-found experiences instead of falling back to the homepage
- [x] 3.6 Add public route tests for direct filtered URLs, Back/Forward restoration, search results, related links, payload failures, and not-found handling

## 4. Static Route Metadata and Entry Documents

- [x] 4.1 Add a post-build route document generator that derives public and article HTML files from the built shell and validated manifest
- [x] 4.2 Inject route-specific title, description, canonical, Open Graph metadata, and initial route into each generated entry document
- [x] 4.3 Update client-side navigation to keep document title, canonical link, description, and Open Graph metadata synchronized
- [x] 4.4 Generate a production-compatible `404.html` and update nginx guidance for route documents, SPA fallback, discovery files, and media/API proxy behavior
- [x] 4.5 Add static-output tests that inspect route HTML without JavaScript and verify metadata, asset references, discovery files, and not-found output

## 5. Content Editing Integrity

- [x] 5.1 Add summary and cover inputs to the post editor and preserve all validated metadata in preview, save, reload, and generated output
- [x] 5.2 Return structured field errors from post and managed-metadata endpoints and render actionable errors without losing unsaved form values
- [x] 5.3 Track each loaded post's original identity and use an explicit update request when date or slug changes
- [x] 5.4 Implement safe post path moves for local storage with target conflict checks, write-before-delete ordering, and incomplete-move errors
- [x] 5.5 Implement conflict-aware GitHub updates and safe path moves that translate stale SHA and cleanup failures into stable API error codes
- [x] 5.6 Add dirty-form tracking and confirmation before loading another post, changing workspace context, logging out, or leaving the page
- [x] 5.7 Add API and store tests for invalid fields, duplicate slugs, successful identity moves, target conflicts, stale GitHub revisions, and cleanup failure

## 6. Owner Access Security

- [x] 6.1 Validate production owner password and session secret configuration and refuse known defaults or weak values
- [x] 6.2 Add issued/expiry claims, cookie lifetime, robust payload parsing, and timing-safe signature verification to owner sessions
- [x] 6.3 Add bounded per-address login failure throttling with retry metadata and deterministic tests
- [x] 6.4 Add same-origin and CSRF-token validation to authenticated mutations while supporting configured preview and production origins
- [x] 6.5 Apply security response headers with policies compatible with public images, generated assets, and the admin API
- [x] 6.6 Add the API client/session support and visible admin logout flow, including expired-session recovery
- [x] 6.7 Add authentication tests for expiry, malformed tokens, throttling, cross-origin mutation rejection, CSRF success, headers, and logout

## 7. Durable Publishing and Rollback

- [x] 7.1 Define safe public publish-job and release-summary contracts plus configurable release retention and log limits
- [x] 7.2 Persist publish state and release metadata atomically beneath the releases root and restore the latest readable state on process startup
- [x] 7.3 Capture bounded per-job build logs and expose authenticated status, recent releases, and safe log-read endpoints
- [x] 7.4 Extend release verification to cover route documents, manifest version, article payloads, referenced assets, discovery artifacts, and draft exclusion
- [x] 7.5 Implement serialized atomic rollback to an eligible verified release and record the resulting active release
- [x] 7.6 Implement retention cleanup that preserves the active release, rollback safety, and any pending release
- [x] 7.7 Add admin publish polling, terminal success/failure feedback, bounded log display, release history, rollback confirmation, and active-release display
- [x] 7.8 Add publish tests for state restoration, corrupt-state fallback, log bounds, extended verification failures, rollback rejection/success, concurrency, and retention safety

## 8. Preview Verification and Delivery

- [x] 8.1 Run `npm run check`, `npm test`, and `npm run build:static` on `preview` and resolve all failures without overwriting generated source content unexpectedly
- [x] 8.2 Measure and record the manifest, search index, and representative article payload sizes and verify non-article routes do not load all article bodies
- [ ] 8.3 Perform browser QA for desktop and mobile public search/archive/navigation, route metadata, 404 behavior, admin editing, session expiry/logout, publish polling, logs, and rollback
- [x] 8.4 Perform a production-style preview release and rollback using preview-only paths and confirm the previously active preview release remains recoverable after an induced build failure
- [x] 8.5 Update `resources/PRODUCT.md`, `resources/ENGINEERING.md`, `resources/QA.md`, `resources/DEPLOY.md`, `.env.example`, and nginx guidance with the accepted behavior and operational settings
- [x] 8.6 Record preview evidence, remaining trade-offs, and any deferred items in the change before requesting production integration approval
