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
- In-app browser automation was unavailable in this session. Desktop/mobile visual and interactive QA for filters, Back/Forward, article loading failures, admin dirty-state confirmation, and release controls remains unchecked.
- `PUBLIC_BASE_URL` used for this local build was `http://localhost:3000`; a deployed preview must set its actual HTTPS origin before SEO artifacts are accepted.

## Trade-offs and Deferred Items

- Search remains client-side and its 156 KB index is lazy-loaded. A hosted search service remains unnecessary at the current archive size.
- Login throttling is process-local and suitable for the current single API instance; a multi-instance deployment would require shared limiter state.
- Route documents inject crawlable metadata into one built shell rather than introducing a static-site framework migration.
