# Implementation evidence

## Delivered behavior

- A shared pure Atom serializer completes author/self/website metadata, normalizes XML-forbidden code points, escapes text/attributes, orders entries newest first and retains URL-based identities. Both production public-data generation and lossless snapshot preview call it; preview no longer copies cached Atom XML.
- Generated route HTML replaces any previous Atom discovery declaration with one canonical declaration. The existing client metadata updater leaves it intact; no extra client-side synchronization was needed.
- Ordinary public footers link natively to `/atom.xml`, explain reader usage and retain the site's visual styles. The link has a 44px-tall target and uses existing visible keyboard focus styles. Fullscreen experiment renderers and standalone game files were not edited.
- Engineering, product and QA resources document behavior, timestamp limitations and repeatable verification.

## Test-driven evidence

On 2026-11-16, the initial discovery/footer tests failed on the old `/old.xml` target and absent declaration/link. After extracting the prior Atom serialization unchanged, the feed suite reproduced missing author metadata, invalid XML for U+0000 and incorrect reversed input ordering (4 failed, 2 existing behaviors passed). The implementation then passed all 11 feed/discovery cases, with parsed XML and real rendered footer assertions. The public content boundary test uses the actual published-post filter and discovery builder, then removes a previously published article.

## Verification results

- Focused command: `npx vitest run tests/atomFeed.test.ts tests/feedDiscovery.test.ts tests/publicSnapshot.test.ts tests/discovery.test.ts tests/articleCover.test.ts` — 5 files, 20 tests passed.
- `npm run check` passed. `npm test` on Node 22.12.0 — 56 files, 473 tests passed.
- Final `npm run format:check`, `git diff --check`, and `openspec validate improve-blog-feed-subscription --strict` passed. The tracked generated manifest has no diff after the final full-content rebuild. All 13 implementation tasks are checked only after their corresponding test, build, browser or documentation evidence was inspected.
- Initial full-suite attempt on Node 24.22.3: 4 files / 22 guestbook tests failed, with 451 passing. `guestbookApi`, `guestbookBackup`, `guestbookCore` reported SQLite ABI 127 versus 137; `guestbookRuntime` reported the same mismatch and one startup timeout. Investigation located the existing Node 22.12 runtime under `output/guestbook-runtime/`; using it resolved all failures without guestbook changes.
- `PUBLIC_BASE_URL=https://plusplus7.com npm run build:public-preview -- output/carriage/curation/20261113-map-fix/snapshot` passed with 36 articles and preserved article HTML/media references. This also exercises regeneration from a snapshot containing the older cached Atom file.
- `verifyRelease("dist")` passed, including initial JavaScript and hero resource budgets.
- `npm run qa:preview-release` passed: isolated publish, rollback to `preview-previous`, deliberate missing-dist failure and preservation of the active pointer. It rebuilt local fallback content; the initially clean tracked generated manifest was restored and the full-content preview rebuilt afterward. Production pointers/processes were not accessed.
- `node scripts/qa-feed-subscription.mjs` passed against the full-content build: 36 entries, canonical `https://plusplus7.com/atom.xml`, XML content type and native XML response; one discovery link in raw home/archive/article HTML and after SPA navigation; footer/focus/44px target/no horizontal overflow at 1440px and 390px. All six footer screenshots were visually inspected.

Private artifacts: `output/feed-tests.log`, `output/feed-build.log`, `output/feed-preview-smoke.log`, and `output/feed-subscription/{result.json,footer-*.png}`. Timestamp behavior intentionally retains build/manifest update time for the feed and publication-date timestamps for entries; it does not track actual article edits. No production deployment or external-reader interoperability claim is made.

## Follow-up: Header subscription link

The owner requested a second “RSS 订阅” entry immediately after “关于” in the top navigation. The spec/design/tasks were updated before implementation. A rendered-shell test first failed because the header ended at “关于”; adding a native anchor made all 6 discovery/footer/header tests pass. The footer remains present.

The 36-article preview was rebuilt and the browser QA passed for both entry points, header ordering, keyboard focus and native XML navigation at 1440/390px. All six new header screenshots were inspected: desktop keeps one header row; mobile uses the existing wrapping header with readable links and no horizontal overflow. No CSS adjustment was necessary. Captures now include `header-*.png` and `footer-*.png` (12 total); `result.json` confirms header native navigation.

Fresh checks: `npm run check`, `npm test` (56 files / 474 tests), `npm run format:check`, `verifyRelease("dist")`, full-content preview build and `git diff --check` passed. The tracked generated manifest remains unchanged. The existing loopback preview at `http://127.0.0.1:4177/` serves the rebuilt files. Product and QA resources now describe both subscription entries.

## Follow-up: Compact footer

The owner requested moving the footer subscription after the author/hosting credits and removing the explanatory sentence. The final proposal/spec/design now describe the inline link immediately after “ECS & Azure”, without explanatory text. A rendered-footer test first reproduced the wrong ordering, then passed after the move. The full-row subscription wrapper was removed; existing footer separators and responsive wrapping now apply. The header entry remains unchanged.

The full-content preview was rebuilt. Browser QA passed with updated footer keyboard order, text exclusion, link placement and native navigation; desktop and 390px footer captures were inspected (desktop inline after hosting, mobile natural wrapping without overflow). Fresh typecheck, all 474 tests, full formatting check, release verifier and diff whitespace check passed. Product/QA resources and the running local preview reflect this final layout.

## Owner-authorized production deployment

The owner's later “部署上线” instruction authorized production rollout together with the homepage icon change. Guarded activation at `2026-11-16T10:09:28.292Z` selected `20261116-rss-home-icons-dirty`, with prior release `20261115-160125` retained for rollback. Actual production content contains 37 articles/12 photos and was preserved; the Atom feed was regenerated from that content. Public Chromium checks passed for canonical self link, author, namespace, 37 matching entries and `text/xml`; raw home/archive/article discovery, header placement after “关于”, footer placement after “ECS & Azure” without description, and native XML navigation passed at desktop/mobile sizes. Production screenshots were inspected. See [deployment record](../../../../resources/DEPLOY_2026-11-16_RSS_HOME_ICONS.md) and `output/deploy/20261116-rss-icons-public-main/feed/` for exact operations, rollback and private evidence.
