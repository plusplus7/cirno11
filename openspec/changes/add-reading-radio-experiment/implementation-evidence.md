# Reading-radio implementation evidence

## Scope and brainstorm

User delegated direction, design and implementation without confirmation. Three directions were evaluated against the actual36post/11photo archive and prior anti-navigation preferences; reading radio was chosen for immediate content and transparent visitor control. Independent builder review found no blocking ambiguity. User-facing tradeoffs and builder choices are in design.md; OpenSpec tasks are the completion authority. Branch `experiment/reading-radio` is based on `ab5ee19`. No merge, production deployment, source-content edit or owner API mutation.

## Tests-first and review

- Model suite first failed missingmodule; six tests then passed classification, sparse/whole budgets, full inventory, rotation, query parsing and invalid/stale pocket IDs. An initially overspecific match assertion was corrected to the genuine first matched title substring; the classification requirement remained unchanged.
- Route test first returnednot-found and browser entry404; after lazy/static routing and UI, both passed. Full-reader browser test then failed absentarticlebody before the native reader implementation, passed after intent-only loading/validation/retry/focus.
- Independent review reproduced a valid no-thumbnail photo causing original fetch before intent and a clipped1440x600 layout. New browser regression recorded originalrequests1 before the fix and0 afterward; unavailable preview retains title/open controls. Short-screen footer now ends at600px; mobile sheet starts at607px with no horizontal overflow. Corrupt/stale pocket feedback and slider aria-valuetext were also fixed. Fresh independent re-review reports no critical/important findings.

## Fresh verification

`npm run check` passed; `npm test` passed28files/299tests. Correct lossless-preview build completed with36articles, consistent embedded/public metadata, and release verification passed. Browser `qa-reading-radio.mjs` and `qa-reading-radio-failures.mjs` passed: tuning/keyboard,5/15/unlimited state, edition/Back/reload, pocket persistence, catalogue/search/share, native reader/full payload/error/retry/Escape/focus, real photo original-on-intent, missingthumbnail+optionalmetadata failure, manifest503 recovery, corrupt/blocked storage, deniedclipboard manualURL, emptyinventory, desktop900/600height,390x844/reducedmotion, canonicalhomeexit/scrollmode cleanup and home chunk isolation.

Source fidelity report `output/reading-radio/source-fidelity.json` confirms36 exactarticleHTML/sourcecovers and97inlineimage references unchanged,11photo metadata rows unchanged and all original identities preserved. Initial public JavaScript269949rawbytes≤270000; radio chunk/styles are async and not requested by ordinary homepage. No original media is downloaded merely to populate missing preview art. Original-photo functional test uses the same genuine photograph's prepared bytes at its real original URL; no full-resolution quality/transfer claim is inferred from that fixture.

Screenshots inspected: `output/reading-radio/arrival.png`, `desktop.png`, `mobile.png`. Walnut/brass control cabinet, green compartment, real-photo paperframe, readable article sheet and narrow layout are retained. No external fonts, newdependencies, audio or remote AI endpoint.

## Local delivery

`npx rsbuild preview --host 127.0.0.1 --port 4177` is running as local Node listenerPID87096, loopbackonly. HTTPGET `/lab/reading-radio/` returns200. Directpreview <http://127.0.0.1:4177/lab/reading-radio/>. Current server reads finalbuilt dist; no admin API is required. Rebuild/start commands, limitations and QA links: `resources/READING_RADIO.md`. Server is intentionally left running for user review; branch remains separate from master.
