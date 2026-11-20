## Preview Evidence

- Branch: `preview`.
- Baseline before this change: TypeScript passed and 26 tests passed; the carried Lab/friend/photo working tree was preserved.
- Final automated checks: `npm run check`, `npm test`, `npm run build:static`, and the extended `verifyRelease('./dist')` verifier.
- Static output: version 2 manifest with 34 summaries and no article HTML, 34 independent article payloads and route documents, 8 year archives, lazy search index, `404.html`, sitemap, robots policy, and Atom feed.
- Measured output after build: manifest 28,789 bytes; search index 155,955 bytes; representative newest article payload 3,880 bytes. Non-article routes no longer receive all article HTML.
- Local API smoke: unauthenticated session returned a safe public response with CSP, frame, sniffing, and referrer headers; an unauthenticated content mutation returned 401.
- Preview release smoke: published release `20260728-074900`, rolled back to `preview-previous`, then induced a missing-dist failure; the active preview release remained `preview-previous`.

## Remaining Acceptance Work

- The malformed GitHub source date for `202102.DoubleEntryBookkeeping` is normalized to `2021-02-17` by the compatibility reader so preview builds succeed, but the external content repository source file still needs correction through the owner workflow. No external content write was performed implicitly.

On 2026-11-19 an authenticated read of the original GitHub file confirmed the raw value remains `2021-2-171 7:07`. The public manifest reports `2021-02-17`. Task 1.5 remains open pending the source correction.

A production GET for an unknown article route returned HTTP 200 and the homepage title in the raw HTML. Chromium renders a not-found state after hydration. The ingress response still needs correction to pass the unknown-route scenario. Task 8.3 remains open.

## 2026-11-20 production follow-up

- Corrected the single date line in the original GitHub Markdown to `2021-02-17` in content commit `cb70df81d961df2697b32f4a3f4d5072a1ba7bfc`. The write was guarded by the source blob SHA, and an authenticated read verified the exact expected bytes. Task 1.5 is complete.
- The first production nginx change returned the generated 404 document with real HTTP 404 for missing article routes. Checked all 37 valid article routes for 200 and pre-rendered content, plus missing routes with and without trailing slashes and query strings. Unmatched non-article routes still used the compatibility fallback at that point. [Production article verification and rollback](../../../../resources/DEPLOY_2026-11-20_READING_FOCUS.md)
- In-app browser automation was unavailable in this session. Desktop/mobile visual and interactive QA for filters, Back/Forward, article loading failures, admin dirty-state confirmation, and release controls remains unchecked.
- `PUBLIC_BASE_URL` used for this local build was `http://localhost:3000`; a deployed preview must set its actual HTTPS origin before SEO artifacts are accepted.

## 2026-11-20 whole-site 404 preview

- The November 19 isolated browser matrix covered desktop and mobile search, archive and navigation, metadata, editing, session expiry and logout, publish polling and logs, and rollback. Its coverage and logs are recorded in [Reading and editorial home implementation evidence](../2026-11-20-improve-reading-experience-and-editorial-home/implementation-evidence.md#2026-11-19-isolated-acceptance).
- A fresh isolated static build with a published article and enabled and disabled Unicode Markdown Lab pages passed `verifyRelease`. Chromium at 1440px and with Pixel 7 emulation verified clicking and reloading the published Lab page, its title and body, the published article, and real HTTP 404 for missing general, Lab and article pages.
- nginx integration tests additionally verified both owner entry URLs, static Lab and photography routes, article JSON, and the generated 404 response with `no-cache`. Builds mark the presence of generated Markdown Lab routes. Unmarked rollback releases still receive the shell for missing non-article routes, so their existing Lab detail URLs remain reachable.
- The isolated preview publish activated `20261120-065236` with the marker and only the enabled Markdown Lab document. Rollback restored `preview-previous` and the deliberate missing-dist failure left it active. The base suite passed all 539 tests. The operations suite passed 253 tests with 22 skips.
- The production SRE audit found one enabled Markdown Lab detail that currently needs the shell fallback. Task 8.3 remains open pending production activation and ingress checks of the candidate on the real vhost.
- The owner confirmed the browser walkthrough. A follow-up production GET returned HTTP 404 for `/blog/qa-missing-post` and HTTP 200 for `/qa-missing-page` and `/lab/qa-missing-tool`. The published Lab detail and both owner entry URLs returned 200. The general and Lab HTTP status checks remain open.

## 2026-11-20 production whole-site 404 acceptance

The scoped nginx and route document deployment closed task 8.3. Independent verification on the primary domain passed 29 GET and HEAD checks. Missing ordinary pages, Lab paths, and article paths returned the generated HTTP 404 document. Published articles, the published Markdown Lab detail, experiments, photography, both owner entry URLs, session and guestbook configuration APIs, discovery artifacts, and the initial script remained available. Chromium at 1440px and with 412px Pixel 7 emulation verified the visible not-found states, Lab detail navigation and refresh, and the login form. The existing release, publish ledger, and API and guestbook processes stayed in place. [Production verification and rollback](../../../../resources/DEPLOY_2026-11-20_WHOLE_SITE_404.md)

## Trade-offs and Deferred Items

- Search remains client-side and its 156 KB index is lazy-loaded. A hosted search service remains unnecessary at the current archive size.
- Login throttling is process-local and suitable for the current single API instance; a multi-instance deployment would require shared limiter state.
- Route documents inject crawlable metadata into one built shell rather than introducing a static-site framework migration.
