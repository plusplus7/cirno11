# Frontend audit and focused upgrade — 2026-10-22

## Audit before implementation

Inspected App.tsx (all public routes, shell, reusable SiteLink/PageHeader/SectionHeading/TagList/EmptyState/PhotoImage), ArticleReadingExperience.tsx, AdminApp.tsx, app.css, publicRouting.ts, generated content, and product/engineering/QA notes. Captured fresh baseline Home and Blog renders at 1440 and 390px in output/playwright/archive-refinement/before/.

The existing Annotated Field Archive is already substantially implemented; the older completed change is historical evidence, not work performed in this session. Current language: warm paper, forest links, local serif titles, sans body, monospace metadata, rules, minimal motion. Good foundations include semantic links, content-first mobile archive order, progressive filters, independent article reading canvas, responsive generated imagery, recovery states and reduced-motion support.

Problems observed now: the oversized home introduction and generic illustrated collage postpone writing; a 64px repeating background grid competes with section rules; headline sizes overwhelm supporting information; metadata is often below 12px; home sections have uneven label/header rhythm. The archive repeats global navigation in a secondary rail, makes search an extra disclosure, and uses undersized targets. Two overlapping public CSS systems obscure the effective values. There is no UI component framework; some native controls and inherited pill styles nonetheless feel like stock controls. Photography and Lab retain older bordered cards; admin is a separate utilitarian dark workspace with dense forms and lists. About is functional but undistinguished. These latter compositions need dedicated follow-up rather than a superficial restyle. Iconography is already restrained (arrows and copy hashes); preserve it.

## One direction: Personal Field Journal

Thesis: a working archive of an engineer who writes, travels and photographs. Real published photography and a compact introduction establish identity; writing remains the primary route into the archive. Keep the compatible Annotated Field Archive palette and reading experience, remove ornamental background lines and emphasize hierarchy through typography/alignment/space.

Typography: local editorial serif headings with CJK fallbacks; humanist sans body at 16px; monospace metadata at least 12px. Page titles 36–56px, home lead title 28–44px, section titles 26–36px; generous CJK title leading. No remote font requests; appearance varies by installed font.

Colors: warm canvas #f4f1e9, paper #fbfaf5, ink #20241f, muted #575f57, line #d5cec0, strong line #8f9289, forest #1e6654/#154a3d, oxide focus #a2472f. Flat continuous canvas; subtle surface only for inputs and actionable state areas. No shadows or glass.

Spacing: existing 4/8/12/16/24/32/48/64px rhythm; explicit gutter, section-gap, control-height and content-measure tokens. Borders: 1px separators, strong rule at major boundaries, functional radius 4px, no added cards. Icons: text arrows for navigation, no decorative icon package. Motion: 140ms color/border/opacity feedback and existing short disclosure, reduced-motion respected.

Desktop: compact asymmetrical masthead with genuine photograph and its caption, lead/supporting writing columns, archive date/content alignment. Mobile: introduction, image and writing in reading order; compact stats; 44px navigation and filter targets; long titles wrap without horizontal scrolling. At narrow tablet widths writing becomes one column before it is compressed.

## Phased plan (implement focused half)

### Phase 1 — Foundation
- [x] Consolidate effective public palette declarations, simplify the canvas, introduce gutter/section/control and title roles, raise small type to 12px minimum.
- [x] Refine shared heading, navigation, tag, focus and state treatments; add a keyboard skip link without disturbing routing or admin styles.

### Phase 2 — High-impact screens
- [x] Home: compact introduction, genuine published photo with title/date, consistent section labels and restrained lead title. Keep generated illustration as no-photo fallback.
- [x] Blog: compact archive header, immediately visible search, orderly date/title/excerpt rows, readable metadata and optional filter disclosure. Retain query/tag/year/month URLs, reset and Back/Forward.
- Deferred: full Photos, Lab, About, admin compositions; article retains its existing dedicated reading canvas.

### Phase 3 — Interaction polish
- [x] Minimum 44px standalone navigation/search/filter controls; clear expanded/pressed/focus states and loading/error announcements; content wrapping and reduced motion.
- [x] Verify search, filtering, reset and keyboard skip navigation in the browser; preserve retry and native link behavior.

### Phase 4 — Visual verification
- [x] Render Home/Blog at 1440, 768, 390 and narrow 320px; inspect real screenshots, capture article regression and deferred routes.
- [x] Exercise no-result, loading/error recovery, keyboard focus, reduced motion and overflow. Iterate on observed defects.
- [x] Run check, tests, static build and release verification. Record exact results and screenshot paths here.

## Skills

Installed repository-local copies using the skill-installer helper: anthropics/skills skills/frontend-design and nextlevelbuilder/ui-ux-pro-max-skill .claude/skills/ui-ux-pro-max. Global copies already existed. Frontend-design emphasizes intentional typography and avoiding generic AI styling; UI/UX Pro Max supplies accessibility, responsive and interaction checks. Its generated motion-heavy portfolio direction did not fit this archive and was rejected. Existing Playwright skill supplies rendered verification. Repository-local skills are discoverable on the next turn.

## Delivered scope and evidence

Implemented the focused half: public foundation/shared primitives, Home and Blog. Article, Photos, Lab, About and admin received regression renders; their full compositions were not redesigned. Existing user profile-name edit was preserved. No new dependency, route, API, content model, or publishing operation was introduced.

### Token changes

| Token | Delivered value / purpose |
| --- | --- |
| `--type-meta` | Public override 0.75rem, previously 0.72rem |
| `--type-small` | Public override 0.875rem, previously 0.82rem |
| `--type-heading-page` | clamp(2.25rem, 4vw, 3.5rem), formerly up to 4.4rem |
| `--type-heading-section` | clamp(1.625rem, 2.8vw, 2.25rem), formerly up to 2.6rem |
| `--type-heading-story` | New clamp(1.75rem, 3.2vw, 2.75rem); replaces the up-to-3.8rem home lead |
| `--gutter` | New clamp(1rem, 4vw, 3.5rem) |
| `--section-gap` | New clamp(2.5rem, 5vw, 4rem) |
| `--control-height` | New 2.75rem / 44px |
| `--control-border` | New #777e73, measured 4.01:1 against paper |
| `--measure-home` | New 70rem, names the existing home maximum measure |

The existing warm/forest palette, font stacks, 4px functional radius, 140ms motion, 736px reading measure and 168px outline track were preserved. Public background is now flat; header blur and repeating grid removed. Public overrides are grouped in the existing foundation block; the older base stylesheet still needs a separate consolidation pass.

### Components and UX

- PublicShell: keyboard skip link and focusable content target, readable/tappable navigation, profile heading corrected to H2 so routes retain a single H1.
- Home: compact introduction, owner-specific summary, About link, published photo/caption/date, high-priority thumbnail loading through the existing fallback chain, generated-hero fallback when no selected photo exists, more restrained balanced story title, consistent section headings, compact mobile stats.
- PhotoImage: optional priority mode; regular gallery images remain lazy.
- BlogList: search initially visible, without stealing focus or opening a mobile keyboard; filter disclosure retained; semantic pressed states; readable date and reading-time column; live result feedback; accurate search-error heading and alert plus retry. Existing query/tag/year/month URLs and Back/Forward retained.
- Shared CSS: flat surfaces, authored control boundaries, 44px search/filter controls, 44×44px mobile navigation, tablet single-column writing, wrapping and focus feedback.

### Fresh rendered verification

Playwright browser renders were visually inspected. Primary capture directory: `output/playwright/archive-refinement/after/`; baseline captures: `output/playwright/archive-refinement/before/`.

| Screen | Desktop | Tablet | Mobile |
| --- | --- | --- | --- |
| Home | `home-desktop.png` | `home-tablet.png` | `home-mobile.png`, `home-mobile-viewport.png` |
| Blog | `blog-desktop.png` | `blog-tablet.png` | `blog-mobile.png` |
| Article regression | `article-1440.png` | `article-768.png`, `article-1020.png` | `article-390.png` |

Additional captures: `home-narrow.png`, `blog-narrow.png`, `blog-no-results.png`, `blog-filtered.png`, `blog-loading.png`, `blog-error.png`, `blog-keyboard-focus.png`, `article-effective-200-percent.png`, and `regression-{photos,lab,about,plusplus7_admin_portal}.png`.

Observed and corrected: long lead-title wrapping; undersized navigation width; excessive mobile masthead height; search failure presented as zero matching results. Final Home lead block starts at y=766/631/807/767 at widths 1440/768/390/320. At 390px the Blog first post begins at y=547; mobile navigation is at least 44×44px and filters at least 44px high. No document overflow at these widths. Article body remains 736px at 1440 and 1020, desktop outline hidden at 1020; effective doubled-scale layout at 720px has no overflow. This is a reduced-layout-width check, not an OS/browser zoom certification.

Search `clawclamp` returned its article; Back restored 36 results and Forward restored one. No-result recovery, year filtering, reset, forced search-index loading/failure and successful retry were exercised. Keyboard skip is visible at y=8 and Enter focuses `page-content`. Reduced motion yielded 0.00001s transitions. Measured text contrast against canvas: ink 13.95:1, muted 5.85:1, forest 6.03:1, focus 5.35:1.

Initial baseline captures were made before starting the local media server, so their gallery thumbnails show unavailable states. Final captures use the existing local media server and genuine media; no media-serving fix was part of this change. Font rendering depends on local installed Latin/CJK fonts. Full cross-browser and assistive-technology certification remains outside this pass.

### Automated verification

- `npm run check`: passed.
- `npm test`: all 12 files / 83 tests passed.
- `npm run build:static`: passed, total output 335.1kB / 102.9kB gzip; public app JS 70.5kB raw plus React 189.1kB raw, below the existing 270kB initial-JS budget.
- `verifyRelease('./dist')`: passed, including static article output, public/admin isolation, responsive generated imagery and release budgets.
- `git diff --check`: passed.

Generated site-data content changes from the local-content build were restored to their original tracked state; those unrelated content/media URL updates are not part of the UI patch. Build output and screenshots remain ignored local artifacts. No deployment or release activation was performed.

### Remaining work (second half)

1. Photography: composition for landscape/portrait collections, caption hierarchy and proper gallery-dialog focus management.
2. Lab and About: purpose-specific layouts, clearer project destinations and a stronger biographical hierarchy.
3. Admin: dense editing layout, forms, save/publish feedback and accessibility as a dedicated workstream.
4. Foundation follow-up: remove legacy duplicate CSS selectors, reduce repeated archive navigation, and review article title scales separately rather than broadening this pass.
5. Content cleanup: some historical excerpts contain Markdown/comment syntax; preserve content now and address parsing/content quality independently.
