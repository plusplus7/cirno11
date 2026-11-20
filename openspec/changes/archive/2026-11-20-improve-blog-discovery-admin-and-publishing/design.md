## Context

The public site is a React SPA whose build imports one generated JSON document containing all public metadata and every rendered article body. Express is owner-only and delegates content reads and writes to either GitHub or local files. Publishing runs `npm run build:static`, copies `dist` into a timestamped release, verifies only `index.html`, and atomically changes the active symlink. Job state exists only in process memory.

The archive currently contains 34 public posts, so client-side search remains practical, but the data shape and build output need to scale without forcing every route to download all article HTML. The site must remain deployable as static files behind nginx, use GitHub as the intended source of truth, and preserve the existing local fallback. Existing uncommitted Lab, friend-link, and photo work is carried onto the `preview` branch and must remain functional.

## Goals / Non-Goals

**Goals:**

- Make old content discoverable through search, chronological archives, shareable filters, and related navigation.
- Give public routes crawlable route-specific metadata and generate standard discovery artifacts.
- Separate archive metadata from article bodies while retaining static hosting and client-side navigation.
- Enforce the same content invariants in the admin API, local/GitHub stores, and static build.
- Protect the owner surface with expiring authenticated sessions and practical abuse/mutation defenses.
- Persist publish outcomes, expose logs and releases, verify meaningful release contents, and provide safe rollback.
- Keep all implementation and preview validation on the `preview` branch.

**Non-Goals:**

- Comments, accounts for public visitors, newsletters, or external hosted search.
- Replacing GitHub with a database or introducing a distributed job queue.
- A full static-site framework migration in this change.
- Multi-owner roles or a general-purpose CMS permission model.
- Automatic rewriting of old article prose, summaries, or covers.

## Decisions

### 1. Generate a public manifest plus per-post payloads

Build-time generation will replace the monolithic site data shape with a small public manifest containing post summaries, photos, Lab items, friend links, About content, archive buckets, and generated timestamps. Full rendered post bodies will be emitted as per-slug JSON payloads and loaded only by article routes. A version field will make incompatible generated formats fail clearly.

This keeps the React application and nginx deployment model intact while eliminating the cost of loading all article bodies on unrelated routes. A full framework migration was rejected because it would combine product work with a high-risk platform rewrite.

### 2. Add a deterministic build-time search index

The generator will normalize title, summary, tags, date, and Markdown plain text into a compact index. The browser will load the index only when search is opened and apply deterministic weighted matching: title and tags first, then summary and body text. Search results will link to existing post routes and remain usable without a server API.

Hosted search was rejected because the archive is small, public, and already generated at build time. If the index later becomes too large, its versioned contract permits replacing the scorer without changing content storage.

### 3. Make filters and archives URL-addressable

Tags, years, months, and search queries will be represented in query parameters and synchronized through browser history. Related posts will be computed during generation using tag overlap, recency as a tie-breaker, and a fixed result cap. Previous and next entries will use chronological archive order.

### 4. Produce route-aware static entry documents

After the Rsbuild client bundle is produced, the static build will create route entry HTML for every published article plus public index routes and a `404.html`. Each document will contain the correct title, description, canonical URL, Open Graph metadata, and initial route. The same build will emit `sitemap.xml`, `robots.txt`, and an Atom feed. Client-side navigation will update document metadata after route changes.

Copying and injecting the built shell was chosen over adding a second rendering framework. Generated metadata and route documents will be derived from the same validated manifest to prevent disagreement.

### 5. Introduce shared runtime content schemas

A shared schema layer will validate post frontmatter, photos, Lab items, friend links, About content, publish requests, and generated manifests. Validation will require parseable canonical dates, safe unique slugs, unique IDs, valid external URLs, valid internal routes, and required fields. The build will reject duplicate public slugs and drafts found in public payloads.

The schema layer will return structured field errors to the admin. Type assertions alone were rejected because API callers and GitHub documents are untrusted runtime input.

### 6. Treat post identity changes as explicit moves

The editor will retain the originally loaded slug/path. Updating an existing post will call an update endpoint with the original identity. Stores will validate and write the new document before deleting the old path; if deletion fails, the operation will return a conflict/error and the build's duplicate detection will prevent publication. GitHub SHA conflicts will surface as `CONTENT_CONFLICT` rather than silently overwriting newer content.

### 7. Harden the owner session without adding an identity provider

Session tokens will contain issued and expiry timestamps and use constant-time signature comparison. Production startup will fail for default or weak admin credentials/secrets. Login attempts will be throttled by IP with bounded in-memory state. Mutating admin calls will require a same-origin request and a CSRF token returned after login; cookies remain `HttpOnly`, `Secure` in production, and `SameSite=Lax`. Security headers will be applied centrally, and the UI will expose logout.

An external OAuth provider was rejected as disproportionate for a single-owner personal site. The in-memory limiter is deliberately single-instance; deployments with multiple API instances must move it to shared infrastructure later.

### 8. Persist publish state and releases on the filesystem

Publish job metadata will be atomically written beneath the configured releases root, with append-only per-job logs and a release index. Admin endpoints will expose the current job, recent releases, bounded log output, and rollback. The UI will poll while a job is pending and show completion or failure without reload.

Release verification will check the shell, route documents, generated manifest version, per-post payloads, discovery artifacts, asset references, and absence of draft slugs. Rollback will only retarget the active symlink to a previously verified release. Retention will preserve the active release, rollback target, pending job, and the newest configured number of verified releases.

A database or external queue was rejected because publication is single-owner, filesystem-local, and serialized by the deployment process.

### 9. Preview-first migration

Implementation stays on `preview`. Existing generated data will be migrated by the generator, not hand-edited. Preview verification will include automated checks, a production-style static build, route inspection, admin editing, publish polling, and rollback. Production integration is a separate explicit action after acceptance.

## Risks / Trade-offs

- [Route HTML injection diverges from the client shell] → Generate all documents from one built template and assert metadata and asset references in tests.
- [Search index grows with article bodies] → Strip markup, normalize and cap indexed body text, lazy-load the versioned index, and record its size in build output.
- [GitHub rename partially succeeds] → Write the new path first, report cleanup failure, and block duplicate identities during the next build.
- [Login throttling loses state on restart or does not coordinate across instances] → Document the single-instance boundary and keep the limiter interface replaceable.
- [CSRF controls break local preview or reverse proxies] → Derive allowed origins from configured public/admin origins and cover HTTP/HTTPS proxy cases in tests and deployment notes.
- [Publish persistence files become corrupt] → Use write-to-temp plus atomic rename, retain the previous readable state, and reconstruct releases from verified directories when possible.
- [Rollback reactivates incompatible assets] → Only list verified releases and keep each release immutable and self-contained.
- [Scope is large] → Implement in vertical phases with passing checks after discovery, editor/security, and publish work; each phase remains independently previewable.

## Migration Plan

1. Create and retain work on `preview`; capture the current dirty working tree without rewriting unrelated changes.
2. Add runtime schemas and generated-data versioning while preserving a compatibility reader for the current manifest during development.
3. Generate split post payloads, search/discovery artifacts, and route documents; update the public client to consume them.
4. Migrate admin editing and authentication endpoints, then add publish persistence, polling, release history, and rollback.
5. Run type checks, unit/integration tests, static build verification, and browser checks on the preview deployment.
6. Before production integration, run a content audit and correct invalid source dates such as the currently malformed 2021 entry through the owner workflow.
7. Roll back the preview deployment by switching its active symlink to the prior verified release. Production remains untouched until explicit approval.

## Open Questions

- What public base URL should the preview environment use for canonical and feed links?
- Should search index the full historical body or cap each article's indexed text to a fixed size after measuring the generated artifact?
- How many verified releases should preview retain by default (the implementation will start with five unless deployment requirements say otherwise)?
