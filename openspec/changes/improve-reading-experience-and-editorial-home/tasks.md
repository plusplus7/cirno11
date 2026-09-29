## 1. Prerequisite and Baseline

- [x] 1.1 Complete and archive `improve-blog-discovery-admin-and-publishing`, or document an explicit exception that assigns each unfinished prerequisite task to this change
- [x] 1.2 Reconcile this change's delta specs and generated-data assumptions against the prerequisite's archived specifications
- [x] 1.3 Audit the carried malformed 2021 source-post date, run prerequisite automated QA commands, and record a clean public-build asset, route-size, and image-transfer baseline
- [x] 1.4 Add representative Chinese, bilingual, duplicate-heading, long-code, wide-table, and article-image fixtures without exposing drafts

## 2. Generated Reading Contracts

- [x] 2.1 Define and validate shared types for article headings, word count, reading minutes, contextual article links, editorial-home data, and responsive image metadata
- [x] 2.2 Implement a deterministic Unicode heading slugger with punctuation fallback and duplicate suffixing
- [x] 2.3 Integrate stable heading IDs and outline extraction into the single sanitized Markdown rendering path
- [x] 2.4 Implement documented Chinese-character and whitespace-word counting plus fixed-rate reading-time calculation
- [x] 2.5 Generate chronological previous/next references and deterministic tag-related article references from published summaries
- [x] 2.6 Extend per-article payload and manifest generation with reading fields while keeping article bodies out of the manifest
- [x] 2.7 Add unit and fixture tests for stable headings, statistics, contextual links, generated validation, and draft exclusion

## 3. Editorial Home Data and Interface

- [x] 3.1 Implement a date-injectable deterministic selector for recent posts, month/day rediscovery with oldest-post fallback, recent photos, and enabled Lab highlights
- [x] 3.2 Generate archive counts and latest-update context without admin-only fields or duplicated article bodies
- [x] 3.3 Validate and serialize the editorial-home model as part of public generation
- [x] 3.4 Replace the fixed home directory with recent-writing, rediscovery, photography, Lab, statistics, and archive-navigation modules
- [x] 3.5 Add polished module-specific empty states for missing posts, photos, and enabled Lab entries
- [x] 3.6 Add responsive home layout, semantic headings, descriptive card names, logical keyboard order, and visible focus styles
- [x] 3.7 Add deterministic selection, draft-exclusion, rendering, empty-state, and keyboard-accessibility tests for the home page

## 4. Article Reading Interface

- [x] 4.1 Render reading time, word count, previous/next links, and related links from generated article data
- [x] 4.2 Implement desktop outline navigation and a compact mobile outline disclosure using generated stable headings
- [x] 4.3 Track the active heading and article reading progress with cleanup-safe observers and scroll listeners
- [x] 4.4 Implement fragment navigation, copyable heading links, sticky-offset focus behavior, and reduced-motion handling
- [x] 4.5 Render keyboard-accessible code-copy controls with exact-text copying and announced success/failure feedback
- [x] 4.6 Implement an accessible article-image dialog with focus containment, Escape and close controls, scroll locking, and focus restoration
- [x] 4.7 Contain wide code, preformatted blocks, tables, outline controls, and media without document-level mobile overflow
- [ ] 4.8 Add unit and interaction tests for outline state, progress bounds, clipboard success/failure, image-dialog focus, route cleanup, and reduced motion

## 5. Search Feedback

- [x] 5.1 Add a deliberate loading state that distinguishes an unavailable search artifact from an empty result set
- [x] 5.2 Implement safe query highlighting with React text fragments across visible matched fields
- [x] 5.3 Preserve and test the existing shareable search, tag, and year URL contract through loading, navigation, and direct entry
- [x] 5.4 Add tests for special-character and markup-like queries, highlighted results, result counts, and no-result feedback

## 6. Static Article Progressive Enhancement

- [x] 6.1 Extend route-document generation to read each published partitioned payload and emit a semantic pre-rendered article container with metadata, stable headings, body, and recovery navigation
- [x] 6.2 Share sanitized article-body and wrapper helpers between static generation and the interactive article to prevent structural drift
- [x] 6.3 Keep the pre-rendered article visible during client startup and payload loading, then atomically remove it only after the matching interactive article is ready
- [x] 6.4 Preserve the pre-rendered article and expose recovery navigation when JavaScript or the article payload fails
- [x] 6.5 Extend release verification for article markers, title/body presence, heading IDs, sanitizer output, asset references, and complete draft exclusion
- [ ] 6.6 Add static-output and DOM-handoff tests proving that exactly one readable article remains after successful enhancement

## 7. Bundle and Image Performance

- [x] 7.1 Extract the owner workspace, API client usage, editor UI, and release-management UI from the public application module boundary
- [x] 7.2 Load the owner workspace through a route-gated dynamic import with accessible loading, failure, and retry states
- [x] 7.3 Add emitted-asset graph verification proving owner-only modules are absent from public routes' initial dependencies and the admin route still loads
- [x] 7.4 Generate versioned AVIF and WebP derivatives for the large home presentation visual at measured responsive widths using the existing image pipeline
- [x] 7.5 Render designated images with `picture`, `srcset`, `sizes`, fallback sources, intrinsic dimensions, and viewport-appropriate eager or lazy loading
- [x] 7.6 Keep gallery thumbnails as defaults and load full photography originals only after an intentional focus action
- [x] 7.7 Establish accepted public initial-transfer, home-image, layout-shift, and static-output budgets from the recorded baseline and enforce them during release verification
- [x] 7.8 Add clean-build tests for responsive derivative existence, dimensions, references, caching behavior, and failure handling

## 8. Verification and Delivery

- [x] 8.1 Run type checking, unit tests, integration tests, static generation, release verification, and production build from a clean generated-output state
- [x] 8.2 Verify generated HTML and assets contain no unpublished metadata, body text, home selection, search record, or route
- [ ] 8.3 Perform desktop and mobile browser QA for the editorial home, direct heading URLs, outline/progress, code copy, image focus, search loading/highlighting, and admin lazy loading
- [ ] 8.4 Perform keyboard-only, focus visibility/restoration, reduced-motion, 200-percent zoom, and document-overflow accessibility QA
- [x] 8.5 Compare final public bundle and image transfer measurements with the accepted baseline and record any justified budget adjustments
- [x] 8.6 Update `resources/PRODUCT.md`, `resources/ENGINEERING.md`, and `resources/QA.md` with the shipped behavior, generated contracts, and repeatable verification commands
- [ ] 8.7 Publish only to the `preview` release, verify the active immutable release, and confirm rollback to the prior verified release remains functional
