# Implementation Evidence

## Automated verification

- `npm run check`: passed.
- `npm test`: 10 files and 58 tests passed.
- `npm run build:static`: passed.
- `verifyRelease('./dist')` through `node --import tsx`: passed.
- Generated manifest, 34 article payloads, 34 route directories, and 34 search entries have matching published slugs; manifest post summaries contain no `html` or `body`.
- Static route regression covers literal dollar sequences so route injection cannot mutate formulas such as `$$`.

## Performance comparison

- Public business JS: 70.7 kB raw / 23.3 kB gzip baseline; 62.4 kB raw / 22.3 kB gzip final.
- React vendor JS: 189.1 kB raw / 59.8 kB gzip unchanged.
- Owner workspace: 24.0 kB raw / 6.8 kB gzip async-only; owner UI marker strings occur only in that async chunk.
- CSS: 21.2 kB raw / 5.1 kB gzip baseline; 27.2 kB raw / 6.2 kB gzip final after home/article components.
- Home visual: 616,037-byte JPEG baseline; 40,208-byte 480px WebP, 43,679-byte 480px AVIF, and 291,095-byte optimized JPEG fallback.
- Static article route documents: 55,662 bytes metadata-only baseline; 282,457 bytes final with sanitized readable bodies.

## Deferred external checks

- In-app browser control is not callable in the current session, so tasks 4.8, 6.6, 8.3, and 8.4 retain their unchecked browser-interaction portions.
- The configured GitHub source still needs the malformed original date corrected through an authorized owner write.
- Preview release activation and rollback are not run implicitly because they change external release state; task 8.7 remains unchecked.

## 2026-11-19 isolated acceptance

- **4.8** ran `node --import tsx scripts/qa-article-browsing.mjs` using Node 22.12.0 and real Chromium. The regression initially failed when Shift+Tab from a newly opened image dialog reached the background. Initial focus now lands on Close so the dialog contains Tab in both directions. The successful rerun checked direct-heading focus, active outline entry, progress from 0 to 100, exact system clipboard contents and an injected clipboard rejection, focus-visible restoration after Escape, unlock on route exit, and heading navigation with reduced motion. Both runs are saved under `output/reading-acceptance-20261119/` as `article-browsing-red.log` and `article-browsing-green.log`.
- **6.6** ran `tests/staticOutput.test.ts`, `tests/articleReadinessObserver.test.mjs`, `tests/markdown.test.ts`, and `tests/publish.test.ts` with Vitest (31 passed). A separate working-tree build using the frozen public data passed `verifyRelease`. The latest `qa-client-refactor.mjs --interactions-only` run on that build held and released the article payload, verified exactly one readable body after enhancement, and verified the preserved static body when payload loading failed.
- **8.3–8.4** ran Chromium at 1440px and 390px against a local static release containing synthetic published and draft posts. Both widths passed homepage and focus-visible, direct heading and metadata, outline and progress, code copy, image modal focus restoration, no document overflow, held search index loading and highlighting, and owner chunk isolation and loading. The private local API fixture exercised sign-in, publication logs, rollback confirmation, and logout. The frozen-content refactor run additionally checked search URL/history, admin editing, publish polling, and session expiration. Separate homepage and outline scripts passed. Native Chromium tab zoom used `chrome.tabs.setZoom(2)`. Both homepage and article viewport widths changed from 1440 to 720 CSS pixels with no horizontal overflow, device pixel ratio changed from 1 to 2, and CSS zoom remained 1. See `matrix-final.log`, `zoom-native-final.log`, and `client-refactor-final.log`.
- **8.7** ran `npm run build:static` and `npm run qa:preview-release` in a second isolated copy with local fixture content. PublishService activated verified candidate `20261119-100251`; the published route was present and the fixture draft was absent. Rollback restored the `preview-previous` symlink and a deliberately failed build preserved it. See `preview-release-final.log`.
- These checks apply to the local candidate. The deployed bundle has no image-dialog focus fix from this session. The carried discovery acceptance remains open. A read-only request for an unknown production article returned HTTP 200 with the home document title, although Chromium displayed the not-found state after hydration. The production source-date correction is tracked separately under the prerequisite exception.

## 2026-11-20 public image-dialog verification

The image-dialog focus fix was deployed to `20261120-reading-focus-7d914de-dirty`. Public Chromium at 1440px and 390px verified the actual release chunk, close-button focus on open, Tab and Shift+Tab containment, and Escape restoring focus to the image control. [Deployment and rollback](../../../../resources/DEPLOY_2026-11-20_READING_FOCUS.md)

The last carried prerequisite, production HTTP 404 for unknown ordinary and Lab routes, passed HTTP and Chromium verification on November 20. [Discovery acceptance](../2026-11-20-improve-blog-discovery-admin-and-publishing/preview-evidence.md#2026-11-20-production-whole-site-404-acceptance)
