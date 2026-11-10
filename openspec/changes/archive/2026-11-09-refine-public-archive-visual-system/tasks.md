## 1. Baseline and Regression Protection

- [x] 1.1 Record the current relevant working-tree diff and desktop/tablet/mobile baseline renders without modifying unrelated user changes
- [x] 1.2 Add or update focused tests for semantic internal-link navigation, article-route shell classification, and preserved query-string routing before changing implementation
- [x] 1.3 Define the rendered acceptance matrix for home, blog, article, loading/empty/error states, keyboard focus, reduced motion, 200-percent zoom, and overflow

## 2. Visual Foundation and Shared Public Primitives

- [x] 2.1 Introduce semantic color, typography, spacing, measure, radius, focus, and motion tokens in the public stylesheet
- [x] 2.2 Apply the editorial serif, humanist sans, and technical monospace roles with resilient local CJK and Latin fallbacks
- [x] 2.3 Implement consistent focus-visible, hover, pressed, disabled, pending, contrast, target-size, and reduced-motion behavior for public interactions
- [x] 2.4 Implement semantic internal-link handling that preserves SPA navigation and native browser link behavior
- [x] 2.5 Consolidate duplicated page-intro, section-heading, text-action, tag, and state presentation into small shared public primitives where extraction improves consistency

## 3. Public Shell and Responsive Information Architecture

- [x] 3.1 Replace the boxed desktop profile/stat presentation with a quieter typographic archive rail on listing routes
- [x] 3.2 Make the brand the home link and simplify primary navigation to Articles, Photography, Lab, and About with semantic active-state treatment
- [x] 3.3 Reorder or condense owner context at narrow widths so route titles and primary content precede repeated profile information
- [x] 3.4 Restyle the footer and correct the admin-route document title without redesigning the authenticated admin workspace

## 4. High-Impact Home and Blog Screens

- [x] 4.1 Recompose Home with a lead story, denser supporting writing, photography contact sheet, compact Lab index, archive statistics, and section-specific empty states
- [x] 4.2 Replace equal bordered home cards with hierarchy based on type, spacing, rules, alignment, and content-specific media treatment
- [x] 4.3 Rework blog search, year, month, and tag controls into progressive disclosure while preserving direct URLs, Back/Forward behavior, active context, and reset behavior
- [x] 4.4 Replace repeated archive cards with editorial rows and verify long Chinese, English, and bilingual titles and excerpts
- [x] 4.5 Ensure the mobile archive exposes its result summary and first article without requiring traversal of the full profile and filter inventory

## 5. Dedicated Article Reading Canvas

- [x] 5.1 Omit the general archive profile rail on article routes while retaining global header and footer identity
- [x] 5.2 Align the back link, article header, reading metadata, body, adjacent navigation, and related links to an approximately 720–760px reading track
- [x] 5.3 Place the desktop outline in an independent approximately 160–176px auxiliary track with a fixed 20–24px gap and restrained active-section marker
- [x] 5.4 Switch to the existing accessible outline disclosure when available width or zoom cannot preserve both tracks and the target body measure
- [x] 5.5 Verify that outline navigation, copied heading links, progress, code copying, image focus, static article fallback, technical-content containment, and route cleanup remain unchanged

## 6. States and Interaction Polish

- [x] 6.1 Unify loading, empty, no-result, error, retry, and unavailable-image typography and spacing while retaining scenario-specific messaging and recovery
- [x] 6.2 Add restrained 120–180ms feedback transitions using color, opacity, underline/rule position, or small transforms only
- [x] 6.3 Verify focus is not obscured by sticky UI and that standalone mobile controls meet the target-size contract or an applicable exception

## 7. Automated Verification

- [x] 7.1 Run `npm run check` and fix only regressions caused by this change
- [x] 7.2 Run `npm test`, including the focused navigation, routing, state, and reading-experience coverage
- [x] 7.3 Run `npm run build:static` and release verification to confirm static article output, public/admin bundle isolation, responsive images, and size budgets remain valid

## 8. Rendered Visual Verification and Delivery Evidence

- [x] 8.1 Render and inspect Home, Blog, and Article at approximately 1440px, 768px, and 390px, including intermediate article widths near the outline transition
- [x] 8.2 Inspect search loading/no-results/error, home empty modules, article loading/error, unavailable media, keyboard focus, reduced motion, 200-percent zoom, and document overflow
- [x] 8.3 Iterate on observed visual defects instead of accepting code-only output, then save representative before/after screenshots and findings as implementation evidence
- [x] 8.4 Document changed tokens, primitives, screens, deferred route-specific redesign work, and any remaining limitations for handoff
