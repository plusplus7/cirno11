## Context

The `preview` branch already generates a public manifest, per-article payloads, route-specific metadata, search artifacts, and immutable releases. The public React application still starts with `createRoot`, renders the home page from fixed navigation cards, loads the owner workspace from the same source module, and fetches article bodies after the route shell appears. The current home image is also a large single JPEG.

This change builds on `improve-blog-discovery-admin-and-publishing`. Its manifest partitioning, draft-exclusion, publish verification, rollback, and security contracts are prerequisites and MUST remain intact. Implementation SHALL begin only after that change is complete, or after an explicit exception records which unfinished prerequisite tasks are being carried forward.

## Goals / Non-Goals

**Goals:**

- Make long articles easier to scan, navigate, quote, copy, and read on narrow screens.
- Make the home page a deterministic editorial view of generated public content.
- Put sanitized article content in the initial static route document without reintroducing drafts or a second Markdown renderer.
- Keep owner-only editor and release-management code out of the initial public bundle.
- Reduce oversized image transfer while preserving the archive's existing visual identity.
- Define automated and browser-verifiable accessibility, static-output, and performance acceptance criteria.

**Non-Goals:**

- Adding comments, accounts, analytics, recommendations based on visitor tracking, or a CMS database.
- Replacing Markdown, the GitHub-backed content store, the existing public URL scheme, or immutable release activation.
- Server-side rendering every React route or introducing a continuously running public rendering service.
- Redesigning the owner workspace beyond the boundary needed for lazy loading.
- Automatically rewriting original photography files stored by the owner.

## Decisions

### 1. Extend generated contracts once and consume them everywhere

The content generation step SHALL derive headings, reading statistics, adjacent/related article references, editorial-home selections, and responsive image metadata. `ArticleHeading` entries contain `id`, `text`, and `level`; article summaries contain `readingMinutes` and `wordCount`; the full article payload contains the sanitized HTML and headings. Home selections reference existing public slugs or media records rather than duplicating article bodies.

Heading IDs SHALL come from one shared deterministic slugger used during Markdown rendering and metadata extraction. It normalizes Unicode text, preserves useful Chinese characters, collapses punctuation/spacing, uses a non-empty fallback, and suffixes duplicates in document order. This avoids parsing rendered HTML again in React and keeps copied anchors stable across builds.

Reading statistics SHALL be calculated from Markdown text with code/frontmatter removed, using documented Chinese-character and whitespace-delimited word rules and a fixed reading-rate formula. Related entries SHALL use shared tags with deterministic date/slug tie-breakers; previous and next entries remain chronological.

Alternative considered: derive headings and reading time in the browser. That duplicates work, makes static output incomplete, and can produce different anchors between first paint and enhancement.

### 2. Make editorial selection deterministic

The generated home model SHALL include the newest published posts, an archive rediscovery entry, recent photography, enabled Lab highlights, and aggregate counts. Rediscovery SHALL prefer a published post sharing the current month/day when one exists and otherwise select the oldest published post; ties use slug order. The build records the date basis so tests can inject it and releases remain reproducible for the same inputs.

Every editorial module has an explicit empty state. The page does not issue admin requests or fetch all article bodies.

Alternative considered: randomize rediscovery in the browser. Random output harms reproducible builds, visual tests, caching, and shareability.

### 3. Use progressive replacement for static article documents

Route generation SHALL place the same sanitized article HTML used by the public payload into a dedicated, semantic pre-rendered article container. It includes title metadata, headings and body, but no unpublished source, admin fields, or executable markup. The public article loader SHALL keep that container visible while its partitioned payload loads, then atomically replace it with the interactive React article and remove the fallback from the accessibility tree and DOM. If JavaScript or the payload fails, the static article remains readable and navigation back to the archive remains available.

This is progressive enhancement rather than full-app React SSR. It avoids introducing an SSR runtime and avoids attempting to hydrate markup that does not match the current client-only shell. Shared rendering helpers and snapshot tests SHALL keep the static and interactive body structures equivalent.

Alternative considered: render metadata only and retain the client loading state. That does not improve first article paint or no-JavaScript reading. Full React SSR is disproportionate to the current static architecture.

### 4. Enhance article DOM through React-owned components

The article view SHALL render a desktop table of contents and a compact mobile disclosure from generated heading data. An `IntersectionObserver` tracks the active section, while hash navigation and copied heading links use the stable IDs. Reading progress is computed from the article's scroll range and exposed through an accessible, non-blocking progress indicator. Motion and scrolling respect `prefers-reduced-motion`.

Code blocks receive keyboard-accessible copy buttons with success/failure feedback. Query highlighting is created from escaped React text fragments, never injected HTML. Article images open an accessible dialog with Escape/close behavior, focus containment, background scroll locking, and focus restoration. Tables and code retain contained horizontal scrolling instead of widening the page.

Alternative considered: a post-render mutation script. React components provide predictable cleanup, focus behavior, and tests, and avoid duplicated event handlers during route changes.

### 5. Split the owner workspace at the route boundary

`App` SHALL classify the route before loading the owner workspace and use a dynamic import for the admin application and its API/editor dependencies. Public routes receive a public-only shell and chunks. A small authenticated-admin loading fallback is acceptable; admin load failure SHALL provide retry/recovery behavior. Public route chunks may be split further only where measurement shows a benefit.

Build verification SHALL inspect emitted assets/module relationships, not only filenames, to prove that owner editor and release-management modules are absent from the public entry's initial dependency graph.

Alternative considered: maintain one bundle and rely on minification. Minification cannot prevent public visitors from downloading owner-only code.

### 6. Generate responsive derivatives for presentation assets

The build SHALL use the existing `sharp` dependency to create versioned AVIF/WebP derivatives for the large home visual at a small set of measured widths, while retaining a fallback. Generated markup uses `picture`, `srcset`, `sizes`, explicit width/height, eager loading only for the initial prominent visual, and lazy loading for below-the-fold content images. Existing photography thumbnails remain the gallery default; full originals load only when intentionally focused.

Alternative considered: manually commit several derivative files. Build generation prevents source/derivative drift and allows verification of dimensions and references.

## Risks / Trade-offs

- [Static and interactive article markup can drift] -> Use shared generated HTML, stable wrapper contracts, fixtures, and equivalence tests; keep the static fallback until interactive content is ready.
- [Pre-rendering article bodies increases release size] -> Keep one payload plus one route copy per article, measure output growth, and retain per-article partitioning so unrelated bodies are never loaded.
- [Heading algorithm changes can break old copied links] -> Freeze the slugger with Chinese, bilingual, punctuation, and duplicate-heading fixtures; do not change it casually after release.
- [Very long tables of contents can dominate the page] -> Limit navigation to configured heading levels, constrain its viewport, and provide a collapsible mobile presentation.
- [Clipboard, dialog, and scroll behavior varies by browser] -> Provide failure feedback, keyboard paths, reduced-motion handling, and focused browser QA.
- [Image generation adds build CPU and binary failure modes] -> Reuse installed `sharp`, cache by input/options where practical, and fail verification rather than publishing broken references.
- [Lazy admin chunk can hide build-time coupling] -> Add a clean-build admin smoke test and verify public/admin chunk graphs.
- [Prerequisite contract changes during completion] -> Rebase this change's delta specs and generated types against the archived prerequisite before implementation.

## Migration Plan

1. Complete and archive `improve-blog-discovery-admin-and-publishing`, or record an explicit prerequisite exception and reconcile its final specs.
2. Add shared heading, reading-statistic, home-selection, and responsive-image generation with fixture tests while preserving the current manifest version until consumers are updated atomically.
3. Update public types/loaders and implement the editorial home and article enhancements behind generated-data compatibility checks.
4. Add static article containers to route documents, then update the client handoff and failure behavior.
5. Extract the admin route into a dynamic chunk and add emitted-graph verification.
6. Enable responsive image derivatives and budgets, run a clean static build, automated tests, and desktop/mobile keyboard browser QA.
7. Publish to the preview release only after extended verification passes. Roll back by reactivating the prior immutable release; generated contracts and old assets remain intact in that release.

## Open Questions

- The final number of home cards and responsive image widths SHALL be selected from real content and viewport measurements during implementation, while preserving the required module categories.
- The initial performance budgets SHALL be recorded from a clean prerequisite build, then set to require that public initial assets exclude admin code and that the home visual transfer decreases materially without visible regression.
