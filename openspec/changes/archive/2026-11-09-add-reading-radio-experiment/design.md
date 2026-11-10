# Design: 沿途阅读电台

## Context and authority

User explicitly delegates exploration, selection, implementation and local startup without approval checkpoints. All creative choices below are builder decisions under that delegation, not claims of separately approved preferences. Work on `experiment/reading-radio` branched from `ab5ee19`; preserve the canonical carriage and production. OpenSpec artifacts are the design/plan authority rather than a duplicate design document.

The archive contains36 articles and11 photographs. It spans travel, security/algorithms, games/music and everyday records. Historical `Life` tags also occur on mathematics/ML articles: classification must inspect specific technical titles/tags before broad life tags. Avoid a walking world, hidden objects, artificial generated author speech and an extra journey before discovering a title.

## Brainstorm: approaches and selection

| Direction | What it adds | Weakness |
|---|---|---|
| Moving-window photo scroll | Continuous photographic narrative | Writing becomes secondary; repeats the window metaphor |
| Responsive AI travel manuscript | New personalised dialogue/story | Invented author voice, latency and remote-service dependencies |
| Reading radio, selected | Visitor-controlled thematic/time-boxed remix of real content | Requires honest classification, budget and provenance |

Selected radio because it changes content discovery itself: a small visitor intention becomes a finite journey. New content participates automatically, rather than requiring new room hotspots. It is an experimental arrangement engine, not a claimed live AI recommendation or sound broadcast.

## Goals / non-goals

Deliver a polished, tactile alternative to archive lists, with an immediately readable title/photo, visible itinerary and one-step full content. Preserve47/47 published identities, allow jumping to any catalogue item, show exact dates/locations and real excerpts. No fabricated text, voice, place relationships, listening statistics, autoplay, avatars, new image generation, production writes/deploy or homepage takeover.

## Interaction and content contract

- Four channels: 全波段 (`all`), 去远方 (`far`), 拆开世界 (`craft`), 留点闲暇 (`life`). Technical title/tag patterns win over generic life tags; travel words select travel articles; remaining writing is life. Photographs belong to far/all. Reasons describe the actual matched title/tag or photograph location.
- Time settings5,15 and unlimited. Integer article `readingMinutes` contribute to an approximate text-reading total; photography is counted separately, without fictional reading duration. Finite journeys select up to4 whole articles within budget, skipping long items without truncation; if none fit, include the shortest and label the overrun explicitly. Unlimited includes every matching item. Deterministic date/ID order, edition rotation and at most2 photographs in finite journeys; interleave photographs with articles. No duplicates or drafts.
- Default all/15/edition0. Changing channel/time starts at the first journey item. Changing edition rotates eligible content. Visible next/previous and itinerary items navigate immediately. Full searchable catalogue always exposes all published items; selecting one switches to its channel/unlimited so it remains a valid journey member.
- URL `?channel=&minutes=&edition=&item=` is the reproducible state, updated with History API and restored on Back/Forward/reload. Parse unknown/oversized/negative values to defaults; removed item IDs fall back to first. Share copies exact URL; clipboard failure exposes a selectable URL.
- Local pocket toggles only on explicit action; no implicit read tracking. Validate stored IDs against current public inventory, tolerate unavailable/corrupt storage and announce session-only fallback. No server writes.
- One click opens a native modal: actual article payload loaded on intent, unchanged sanitized HTML; photo original loaded only after opening. Explicit loading/error/retry/close; stale responses abort; validate article identity. Escape/focus return supported by native dialog. Canonical article/gallery links remain available.

## Visual design

Materials follow the carriage rather than a generic dashboard: pine-green enamel `#173c36`, deep compartment green `#102a28`, brass `#c8a66b`, paper `#efe4cd`, walnut `#493226`, oxblood ink `#823d32`. Iowan/Songti serif for reading and large Chinese headline, existing sans for controls, local system fonts only. Contrasting cream labels on enamel; ink on paper. No emoji icons, artificial film grain raster, external fonts or decorative endless animations.

Desktop fixed-height compartment: narrow masthead; left tangible radio with an actual labelled range control, channel buttons and duration lever; middle large real photograph/article sheet; right numbered journey strip and full catalogue. The object with the boldest treatment is the tuner; supporting controls remain quiet. Titles and itinerary are visible without opening a container. Paper overlap/contact shadows and brass separators establish physical depth. Wide desktop scrolls within panels. Under980px stack the tuner, current item and itinerary with normal document scrolling; retain44px controls, visible focus and no horizontal overflow. Reduced motion removes transitions; no auto advancing content.

## Architecture

`src/shared/readingRadio.ts`: pure classification, catalogue/journey composition, bounded URL state and local-pocket parsing. `src/client/reading-radio/ReadingRadio.tsx`: independent lazy app; fetch current public manifest, validate with existing public validator, fetch optional carriage public scene only to reuse real prepared photo copies (no room images/chunk). Missing display metadata falls back to the published thumbnail; never request originals merely to fill the dashboard. `ContentReader.tsx`: native dialog and intent-only full content; `radio.css`: scoped visual tokens/layout. App routes to a retryable lazy entry before normal PublicShell. Add static route document and discreet discoverable link.

Do not import the catalogue, photo metadata or radio CSS into initial home JavaScript. Initial public JS must remain≤270000raw bytes; exact release verifier and home request isolation prove this. Lossless preview build stages consistent real published data; do not run bare rsbuild against restored generated source. Local static server serves built direct route on127.0.0.1:4177, with media requests proxied to read-only public host if needed. No production API traffic or owner credentials.

## Failure and acceptance

Empty channel/inventory shows explicit empty content with canonical archive exit. Manifest failure has retry; optional prepared-photo metadata failure does not block text. Photo errors preserve caption and open/next controls. Storage/copy denial remains functional. Tests cover sparse budgets, malicious/removed IDs, interrupted payloads and rapid route changes. Browser verifies keyboard tuner, time/edition changes, URL/back/reload, catalogue, pocket persistence, full article/photo modal, retry and native focus return at1440x900 and390x844, plus screenshots and reduced motion. Run full typecheck/tests, release verifier and inspect screenshots before completion.

## Open questions

None blocking. These scope choices are intentionally made by the builder under the user's explicit no-confirmation authorization. Follow-up experiments could compare actual dwell/reading behaviour; this version adds no analytics.
