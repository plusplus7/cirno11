## Why

The public archive has strong reading, discovery, and fallback behavior, but its visual hierarchy is flattened by generic typography, repeated bordered cards, pervasive pill controls, inconsistent spacing, and mobile layouts that place secondary profile and filter content before the archive itself. A focused visual-system pass can make the site feel like a deliberate personal engineering and photography archive without replacing the behavior already implemented by the active reading and editorial-home changes.

## What Changes

- Establish one "Annotated Field Archive" visual language with semantic design tokens for typography, color, spacing, surfaces, borders, radii, focus, and motion.
- Replace generic or duplicated presentation patterns with shared public primitives for navigation links, page introductions, section headings, actions, tags, and loading/empty/error feedback.
- Redesign the public shell so archive identity remains available without a boxed profile rail dominating narrow screens.
- Recompose the home page around a lead writing story, supporting recent writing, a photography contact sheet, and a compact Lab index using hierarchy rather than a grid of equal cards.
- Rework blog discovery so search, year, month, and tag filters remain shareable but use progressive disclosure and preserve content priority on narrow screens.
- Give article routes a dedicated reading layout: the general profile rail is removed, the desktop outline becomes an independent auxiliary track that does not reduce the reading measure, and narrower viewports retain the existing outline disclosure.
- Normalize hover, focus-visible, pressed, disabled, loading, error, and reduced-motion behavior, with accessible contrast and target sizes.
- Limit this change to the design foundation, shared public shell, home, blog archive, and the high-impact article layout. Full photography, Lab, About, and authenticated admin redesigns remain follow-up work.

## Capabilities

### New Capabilities

- `public-interface-design`: The shared visual system, responsive shell, interaction-state contract, and rendered verification expectations for public routes.

### Modified Capabilities

- `public-personal-site`: Public identity, home hierarchy, archive browsing, long-form article layout, and responsive content ordering become more intentional while existing routes and content behavior remain unchanged.

## Impact

- Primary implementation surfaces: `src/client/App.tsx`, `src/client/ArticleReadingExperience.tsx`, and `src/client/styles/app.css`, with small shared public components introduced where they remove duplicated interaction semantics.
- Public navigation changes from button-only routing to link semantics that preserve SPA navigation while allowing standard browser link behavior.
- Existing generated data, public URLs, search/filter query contracts, article payloads, Markdown rendering, publishing, and admin APIs remain unchanged.
- Verification expands to rendered desktop, tablet, and mobile checks for home, blog, article, state, keyboard, contrast, overflow, and reduced-motion behavior.
- The change builds on the current unarchived `improve-reading-experience-and-editorial-home` implementation and must not regress its remaining interaction, static-output, browser-QA, or release tasks.
