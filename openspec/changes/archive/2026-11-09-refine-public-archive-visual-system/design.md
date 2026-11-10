## Context

The public React application already exposes home, blog archive/detail, photography, Lab, About, not-found, and lazy admin routes. The active `improve-reading-experience-and-editorial-home` change has added generated editorial content, article outlines, progress, copy actions, image focus, search feedback, static article fallback, and responsive imagery, but five test/browser-QA/release tasks remain open. This change builds on that behavior and MUST preserve the current generated-data, static publishing, routing, search URL, and accessibility contracts.

The current public UI has a recognizable warm archive palette and strong article functionality, but most hierarchy comes from large headings, bordered rectangles, and pill controls. The root stylesheet uses many unrelated spacing values, generic Helvetica/system typography, marginal muted-text contrast, and only two broad responsive breakpoints. On a 390px blog viewport, the repeated profile panel, statistics panel, year controls, and tag controls consume the initial view before any article appears. On desktop article routes, the general profile rail and a second outline/body grid create three perceived columns; the body is compressed while the gaps and unused left space remain visually prominent.

The working tree contains extensive user-authored changes. Implementation MUST edit the current files in place, preserve unrelated changes, and avoid resetting or replacing existing work wholesale.

## Goals / Non-Goals

**Goals:**

- Express the site as an intentional personal engineering and photography archive rather than a generic card-based application.
- Establish reusable semantic tokens and primitives so hierarchy comes from typography, whitespace, alignment, contrast, and density.
- Improve the public shell, home page, blog archive, and article reading layout at desktop and mobile sizes.
- Keep normal browser link behavior while retaining client-side navigation for ordinary internal clicks.
- Make interaction states, focus, contrast, touch targets, reduced motion, and loading/empty/error feedback consistent.
- Verify the result from rendered pages at representative desktop, tablet, and mobile widths and iterate on visible defects.

**Non-Goals:**

- A complete redesign of Photography, Lab, About, or the authenticated admin workspace.
- New public routes, content types, generated-data fields, filters, APIs, or publishing behavior.
- Dark mode, theme switching, scroll-driven storytelling, decorative animation, or a component-library dependency.
- Replacing the current SPA approach or introducing a routing framework.
- Changing article outline, clipboard, dialog, progressive-enhancement, or search semantics except where layout and interaction presentation require it.

## Decisions

### 1. Extend the existing warm archive into an "Annotated Field Archive"

The interface SHALL use a continuous warm canvas, deep ink, forest-green identity accent, and restrained oxide focus/accent color. It SHALL avoid a separate card surface for every section. Thin rules, controlled background shifts, alignment, and negative space form the primary grouping vocabulary.

Core tokens will use semantic roles rather than component-specific names. The initial palette is:

- canvas `#f4f1e9`
- paper `#fbfaf5`
- ink `#20241f`
- secondary ink `#575f57`
- subtle surface `#ebe6dc`
- rule `#d5cec0`
- strong rule `#8f9289`
- forest accent `#1e6654`
- strong forest `#154a3d`
- oxide focus `#a2472f`
- danger `#a33a2b`

The implementation SHALL verify contrast in the rendered context before accepting these values. Raw colors remain permitted for content-specific media overlays and syntax/code presentation, but ordinary components SHALL consume semantic variables.

Alternative considered: adopt the UI skill database's soft-UI, indigo-accent recommendation. It was rejected because it is optimized for generic business applications, conflicts with the existing archive identity, and would add the rounded surfaces and arbitrary color language this change is intended to remove.

### 2. Use an editorial type system without a remote font dependency

Display headings will use a local editorial serif stack such as `Iowan Old Style`, `Palatino Linotype`, `Noto Serif SC`, `Source Han Serif SC`, and `Songti SC`. Body and interface text will use a humanist local sans stack led by `Avenir Next`, `Avenir`, `Noto Sans SC`, `PingFang SC`, and platform fallbacks. Dates, counts, paths, and technical metadata retain a compact monospace role.

The scale and line-height roles SHALL be tokenized. Article body measure remains approximately 65–75 characters with a 1.65–1.75 line height. Short display headings may use balanced wrapping as progressive enhancement, but content SHALL retain a natural wrapping fallback.

Alternative considered: download or remotely load a distinctive webfont. It would make typography more uniform across systems, but adds a new availability, privacy, transfer-size, and Chinese-glyph coverage concern that is disproportionate to this pass.

### 3. Replace incidental dimensions with a small spatial and shape grammar

Spacing SHALL come from an 8px-derived scale with 4, 8, 12, 16, 24, 32, 48, and 72px steps. Ordinary surfaces use square or 2–4px corners. Full pills are reserved for tags and compact statuses; navigation, search actions, primary actions, and ordinary filters SHALL not all share the pill silhouette.

Shared public primitives will cover internal links, page introductions, section headings, text actions, tags, and state messages. They may remain small functions close to their consumers unless extraction clearly removes duplicate semantics. The change will not create a broad abstract component library.

### 4. Give the public shell content-first responsive behavior

On desktop listing routes, contextual owner information remains available as a quiet typographic rail without nested profile/stat cards. On narrow routes, repeated owner/profile material SHALL be condensed or moved after primary content so the page title and useful content appear first.

The brand itself links home, allowing the primary navigation to focus on Articles, Photography, Lab, and About without a redundant Home pill. Internal links SHALL be real anchors. The client intercepts only unmodified primary-button clicks to known internal URLs; modified clicks, new-tab behavior, copying link addresses, and browser navigation continue to work normally.

Alternative considered: keep button-only navigation and restyle it. That preserves the current implementation shape but retains weaker browser semantics and does not address information architecture.

### 5. Recompose home and archive content by importance, not equal cards

The home page SHALL give the newest or designated lead story more visual weight, keep supporting stories denser, render photography as a contact-sheet-like sequence, and present Lab entries as a compact index. Empty modules keep their section identity but use typographic state treatment rather than decorative placeholder cards.

The blog archive SHALL retain query, tag, year, and month URLs. Search remains directly available; secondary filters use compact, progressively disclosed controls and a concise active-filter summary. Desktop rows use dates, titles, excerpts, and tags separated primarily by rules and alignment. Mobile visitors SHALL reach the result count and first visible article without traversing the full owner profile and every available filter first.

Alternative considered: preserve all filter chips but make them horizontally scrollable. That reduces vertical height but hides available filters, introduces a competing horizontal gesture, and keeps the undifferentiated pill language.

### 6. Make article routes a dedicated reading canvas

Article routes SHALL not render the general archive profile rail. The article page will use a dedicated desktop grid with an approximately 160–176px outline track, a fixed 20–24px gap, and an approximately 720–760px reading track. The outline is an auxiliary track outside the reading measure; it MUST NOT shrink the body below the target measure. The back link, article header, reading metadata, body, adjacent navigation, and related links align to the reading track.

The outline remains sticky and independently scrollable when long. It uses quiet text and an active-section rule/color marker rather than a card. At widths where both tracks cannot preserve the target reading measure, the desktop outline disappears and the existing accessible `<details>` outline appears above the body. The switch is based on available layout width, with rendered checks around 900–1100px rather than a device label.

Alternative considered: move the outline to a drawer or floating control on all viewports. That gives the body maximum width but makes frequent section scanning less efficient on large screens and hides an already useful article capability.

### 7. Standardize interaction and state behavior with minimal motion

Every interactive element SHALL have an authored focus-visible state. Pointer targets aim for 44px on primary and standalone mobile controls, while inline text links use the WCAG inline-target exception and adequate surrounding spacing. Muted normal text targets at least 4.5:1 contrast. Sticky UI MUST not fully obscure focused content.

Hover and pressed feedback will use color, underline/rule position, or at most 1–2px translation with 120–180ms opacity/transform/color transitions. Search-panel disclosure may retain a short reveal. `prefers-reduced-motion` disables non-essential transitions and smooth scrolling. No new animation dependency will be introduced.

Loading, empty, error, unavailable-image, and retry presentations SHALL share typography and spacing tokens while keeping scenario-specific messages and recovery actions. This pass also corrects the admin route document title but otherwise leaves authenticated admin presentation outside scope.

### 8. Treat rendered verification as part of implementation

Visual acceptance SHALL use real browser renders at 1440px, 768px, and 390px for the affected public routes. Checks include initial viewport hierarchy, long and bilingual titles, archive filters, empty/no-result/loading/error states, keyboard focus, reduced motion, 200% zoom, and document-level overflow. Screenshots are implementation evidence, not substitutes for automated type, unit, static-build, and release verification.

## Risks / Trade-offs

- [Local serif/sans stacks vary by operating system] → Define robust CJK and Latin fallbacks, verify on the available browser environment, and keep layout resilient to metric differences.
- [Changing buttons to links can alter SPA behavior] → Intercept only ordinary internal activation, preserve hrefs and modified-click behavior, and add navigation tests.
- [Progressive filter disclosure can make options less obvious] → Show active-filter summaries, counts, clear reset behavior, and retain shareable URL state.
- [Removing the profile rail from articles reduces persistent owner context] → Keep the global header and footer identity; optimize article routes for reading rather than repeated biography.
- [The new article grid may fail at intermediate widths or 200% zoom] → Switch to the outline disclosure based on available width and verify 900–1100px plus zoomed layouts.
- [A broad CSS pass can regress unfinished active-change behavior] → Work from the current dirty tree, change in small sections, preserve behavioral tests, and verify search, outline, dialogs, static fallback, and public/admin bundle isolation.
- [Only half of the interface is redesigned] → Tokens and primitives apply safely everywhere, but route-specific compositions for Photography, Lab, About, and authenticated admin remain explicitly tracked as follow-up work rather than receiving superficial treatment.

## Migration Plan

1. Record baseline screenshots and measurements from the current working tree and protect unrelated user changes.
2. Add semantic tokens, typography roles, focus treatment, motion rules, and shared navigation/state primitives without changing route behavior.
3. Update the public shell and link semantics, then verify navigation and mobile content order.
4. Recompose Home and Blog while preserving generated data and query-string contracts.
5. Apply the dedicated article canvas, remove the general profile rail on article routes, and verify outline/body behavior across desktop, intermediate, and mobile widths.
6. Run automated checks and rendered visual/accessibility verification; iterate on visible defects and record screenshots.
7. Roll back by reverting only this change's public component and stylesheet edits; generated content, route documents, and published releases require no migration.

## Open Questions

- Final breakpoint values and exact reading/outline track widths will be selected from rendered measurements within the specified ranges, not from device detection.
- The later route-specific redesign order for Photography, Lab, About, and authenticated admin remains outside this change.
