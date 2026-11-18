# Tasks

## 1. Complete the Atom feed

- [x] 1.1 Extract a pure Atom summary serializer and integrate it into public-data generation and lossless public-preview generation; verify parsed XML has the Atom namespace, title, author, stable feed ID, valid timestamps, self link, and website link under a configured public base URL, with no cached Atom file reused by preview.
- [x] 1.2 Add focused feed fixtures covering multilingual/XML-sensitive text, XML-forbidden controls, summary fallback, stable IDs, newest-first ordering, and an empty archive; verify with a real XML parser that intended text survives and malformed XML is never emitted.
- [x] 1.3 Exercise the published-content generation boundary with published, draft, and withdrawn articles; verify the output contains only current published summaries and excludes draft metadata and full article bodies.
- [x] 1.4 Update `resources/ENGINEERING.md` with the feed endpoint, generation ownership, and article-date timestamp limitation; verify the documented behavior agrees with the serializer and fixtures.

## 2. Add automatic discovery

- [x] 2.1 Add the canonical Atom discovery declaration to generated ordinary public route heads and preserve it through the current client metadata updater; verify home/archive/article fixture documents contain exactly one correctly typed absolute link, including when an input shell already contains one.
- [x] 2.2 Add focused route-document regression checks for configured base URLs and escaped attributes; verify existing route canonical metadata and prerendered article output still pass their tests.

## 3. Expose subscription navigation

- [x] 3.1 Locate the current ordinary public shell/footer and add the native “RSS 订阅” link plus concise reader instructions using existing visual styles; verify the anchor targets `/atom.xml` and bypasses SPA routing without changing fullscreen experiment or standalone game layouts.
- [x] 3.2 Verify footer presence on home/archive/article pages, keyboard focus and native navigation, and readable 390px layout in a browser; inspect screenshots and check for horizontal overflow.
- [x] 3.3 Update `resources/PRODUCT.md` with the visible subscription behavior and summary-only scope; verify its wording matches the delivered footer and feed.

## 4. Integrated verification and delivery evidence

- [x] 4.1 Run focused feed/route tests, `npm run check`, and `npm test` on the supported runtime; record actual results and any environment limitations in this change's implementation evidence.
- [x] 4.2 Run the appropriate static build and existing release verifier/preview smoke check sequentially; verify the built `/atom.xml` over local HTTP returns parseable XML with an XML-compatible content type rather than the SPA shell, and contains the canonical configured links.
- [x] 4.3 Exercise client-side navigation between ordinary routes against the built preview; verify exactly one discovery declaration remains and the footer link reaches the feed. Record screenshots and distinguish local verification from any unperformed production or external-reader checks.
- [x] 4.4 Add concise feed QA commands to `resources/QA.md` and summarize implementation evidence; verify `openspec validate improve-blog-feed-subscription --strict` passes and every checked task has supporting evidence.

## 5. Header subscription entry

- [x] 5.1 Add a native “RSS 订阅” link immediately after “关于” in ordinary header navigation, retaining the footer; verify a failing rendered-shell test first, then passing header ordering/target checks.
- [x] 5.2 Rebuild the full-content local preview; verify desktop/mobile navigation layout, keyboard access and native XML navigation from the header, run types/tests/format checks, and update product/QA/evidence documents.

## 6. Compact footer placement

- [x] 6.1 Move the footer subscription link immediately after “ECS & Azure” and remove the reader explanation; verify a failing rendered-footer ordering/description regression first, then passing targeted tests.
- [x] 6.2 Rebuild the preview and inspect desktop/mobile footer captures; verify native navigation, keyboard focus, no overflow, types/tests/format and release checks, then update product/QA/evidence.

## Workflow follow-up

- Archive after implementation and verification are complete, when requested.
- Production deployment and subsequent public-endpoint verification are separate authorized work under the repository's SRE workflow.
