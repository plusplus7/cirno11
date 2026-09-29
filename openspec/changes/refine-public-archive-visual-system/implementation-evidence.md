## Baseline

Captured before product UI edits on 2026-09-28 from the existing dirty working tree with `npm run dev:frontend` and the installed Playwright CLI. The repository already contained 30 modified tracked files plus untracked work for the active reading, discovery, Lab, and Azure changes; this implementation must preserve that work.

### Screenshots

| Route | 1440 × 1000 | 768 × 1024 | 390 × 844 |
| --- | --- | --- | --- |
| Home | `output/playwright/refine-public-archive-visual-system/baseline/home-desktop.png` | `output/playwright/refine-public-archive-visual-system/baseline/home-tablet.png` | `output/playwright/refine-public-archive-visual-system/baseline/home-mobile.png` |
| Blog | `output/playwright/refine-public-archive-visual-system/baseline/blog-desktop.png` | `output/playwright/refine-public-archive-visual-system/baseline/blog-tablet.png` | `output/playwright/refine-public-archive-visual-system/baseline/blog-mobile.png` |
| Article | `output/playwright/refine-public-archive-visual-system/baseline/article-desktop.png` | `output/playwright/refine-public-archive-visual-system/baseline/article-tablet.png` | `output/playwright/refine-public-archive-visual-system/baseline/article-mobile.png` |

### Observed baseline defects

- Home uses three equally weighted recent-story cells with long excerpts; tablet preserves the dense three-column composition.
- Blog mobile shows profile, statistics, all year chips, and all tag chips before the result list; the first article is outside the initial viewport.
- Blog desktop repeats a bordered card for every article and gives filters, tags, navigation, and ordinary actions the same pill silhouette.
- Article desktop combines the general profile rail with a second outline/body grid. The reading body is compressed while the perceived left whitespace and inter-column distances remain large.
- Typography is generic sans throughout, muted text contrast is marginal, spacing values are not systematic, and authored focus/transition behavior is inconsistent.

## Rendered Acceptance Matrix

| Surface/state | Widths or mode | Acceptance evidence |
| --- | --- | --- |
| Shared shell | 1440, 768, 390 | Real internal links, correct active navigation, no redundant Home item, content-first narrow order, no horizontal overflow |
| Home | 1440, 768, 390 | Lead story is dominant; supporting writing is denser; photography reads as a contact sheet; Lab is a compact index; empty modules retain identity |
| Blog archive | 1440, 768, 390 | Search remains immediate; secondary filters disclose progressively; active state and reset remain clear; result summary and first article appear without the full filter inventory on mobile |
| Article | 1440, 1100, 980, 768, 390 | No profile rail; 720–760px reading measure on wide screens; 160–176px outline track with 20–24px gap; disclosure replaces the rail before the body is squeezed |
| Long/bilingual content | 1440, 768, 390 | Titles wrap naturally; article line length and line height remain readable; code, tables, and images do not create document overflow |
| Loading/empty/error | desktop and mobile | Loading, empty, no-result, search failure, article failure, and unavailable media are visually distinct and retain correct recovery actions |
| Keyboard | desktop | Every interactive control has visible focus; sticky UI does not fully obscure focus; outline/image-dialog behavior remains operable |
| Reduced motion | `prefers-reduced-motion: reduce` | Non-essential transitions and smooth scrolling are removed without hiding state changes |
| Zoom | 200% at desktop viewport | Article outline collapses when needed; navigation and controls remain reachable; no horizontal document overflow |
| Admin boundary | login route | Document title identifies the admin route; authenticated workspace is otherwise visually unchanged by this change |

## Post-implementation Evidence

### Direction and implemented scope

The implemented direction is **Annotated Field Archive**: a warm canvas and paper surface, ink-led hierarchy, forest-green semantic actions, oxide focus, editorial serif headings, humanist sans body text, and monospace metadata. Separation now relies on alignment, whitespace, type, and rules instead of repeated bordered cards.

Implemented in this approximately half-scope upgrade:

- Public tokens and typography roles, public-only palette isolation, 8px-derived spacing, 736px reading measure, 168px outline measure, 4px functional radius, focus, and 140ms motion.
- Shared semantic `SiteLink`, section heading, tag, page intro, and state treatments.
- Content-first public shell, semantic brand/navigation links, quieter listing rail, corrected admin document title, and restrained footer.
- Home lead/supporting writing hierarchy, photography contact sheet, compact Lab index, archive statistics, and section-specific empty treatments.
- Blog progressive search/archive filters, active context/reset, editorial rows, mobile-first result exposure, and recoverable search-index failure.
- Dedicated article canvas without the profile rail, aligned header/body/navigation, independent outline track, intermediate-width disclosure, and unified loading/error/retry treatment.

Deferred intentionally: route-specific redesigns for the full Photography, Lab, About, and authenticated Admin workspaces. Those routes inherit the foundation and shell but retain their existing content compositions.

### Final screenshots

| Route | 1440 × 1000 | 768 × 900 | 390 × 844 |
| --- | --- | --- | --- |
| Home | `output/playwright/refine-public-archive-visual-system/after/home-desktop.png` | `output/playwright/refine-public-archive-visual-system/after/home-tablet.png` | `output/playwright/refine-public-archive-visual-system/after/home-mobile.png` |
| Blog | `output/playwright/refine-public-archive-visual-system/after/blog-desktop.png` | `output/playwright/refine-public-archive-visual-system/after/blog-tablet.png` | `output/playwright/refine-public-archive-visual-system/after/blog-mobile.png` |
| Article | `output/playwright/refine-public-archive-visual-system/after/article-desktop.png` | `output/playwright/refine-public-archive-visual-system/after/article-tablet.png` | `output/playwright/refine-public-archive-visual-system/after/article-mobile.png` |

Additional evidence includes `article-intermediate-1020.png`, `article-effective-200-percent.png`, `blog-mobile-focus.png`, `blog-no-results.png`, `blog-search-error.png`, `article-loading.png`, `article-error.png`, `home-unavailable-media.png`, and `home-empty-visual-fixture.png` in the same `after/` directory.

### Measured rendered results

- At 1440px the article has no archive profile rail, a 168px outline track, a 24px gap, and a 736px reading body.
- At 1021px the desktop outline is visible and the disclosure is hidden; at 1020px the outline is hidden and the disclosure is visible. Neither width has document overflow.
- At 390px the blog content precedes the repeated profile context, and the first post begins within two viewports without exposing the full filter inventory.
- Home, Blog, and Article showed no document-level overflow at 1440px, 768px, or 390px.
- Mobile outline controls measured at least 44px high. A keyboard-focused interactive article image received a solid focus outline.
- Reduced-motion emulation produced `0.00001s` non-essential animation and transition durations. An effective 200-percent desktop layout used the disclosure and had no overflow.
- Outline navigation updated the hash and active marker; code copy reported `代码已复制`; reading progress advanced; the article remained overflow-free.
- Search no-result and not-found recovery actions rendered as real anchors. Forced search-index failure displayed a retry button and recovered after the request became available.
- Forced article loading/error, unavailable media, and home-empty fixtures retained distinct messaging and the shared visual foundation.

The local Rsbuild preview returned 504 responses for the newest Azure-backed thumbnail paths during some full-page captures. This was treated as external preview state: the unavailable-media fallback was rendered and inspected separately, while responsive image generation and release verification passed.

### Verification commands

- `npm run check`
- `npm test`
- `npm run build:static`
- `node --import tsx -e "import('./src/server/publish/publishService.ts').then(({verifyRelease}) => verifyRelease('./dist'))"`
- `npm run qa:preview-release`
- `git diff --check`

Fresh final results on 2026-09-28: TypeScript passed; all 12 Vitest files and 77 tests passed; the static build completed at 330.4kB / 102.0kB gzip total; release verification returned successfully; the preview release published, rolled back to the previous release, induced a controlled failure, and preserved the active release; `git diff --check` passed.

A read-only code review was performed. Its search recovery, semantic-link, image-focus, admin-token-isolation, typography-token, leading, and mobile target-size findings were addressed. The follow-up review found no remaining blocking runtime issue.
