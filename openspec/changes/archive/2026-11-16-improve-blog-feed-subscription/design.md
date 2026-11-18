# Design

## Context

See `proposal.md` for motivation and `specs/blog-feed-subscription/spec.md` for the behavior contract. `scripts/generate-public-data.ts` currently serializes the published summary collection into `public/atom.xml`. Rsbuild copies that artifact into the release, and the release verifier already requires its presence. `scripts/generate-route-documents.ts` delegates public head metadata to `src/shared/routeDocuments.ts`.

The active `improve-blog-discovery-admin-and-publishing` change promises an Atom or RSS discovery artifact but does not own a main spec yet. The present change owns the cohesive subscription behavior without rewriting that active change. An in-progress client refactor means implementation must locate the current public shell/footer instead of assuming an older App.tsx layout.

## Goals / Non-Goals

**Goals:** Reuse the existing public content boundary and release process; make feed generation independently testable; preserve endpoint and entry identity compatibility; expose subscription with little visual weight.

**Non-Goals:** No new runtime service, subscription state, external reader integration, full-text rendering, or changes to standalone game/fullscreen experiment presentation. Production rollout is outside this change.

## Decisions

### Keep a single Atom endpoint

Complete `/atom.xml` rather than introduce a second RSS 2.0 serialization. “RSS 订阅” is the visitor-facing label for the Atom endpoint. This preserves existing subscriptions and avoids two artifacts drifting. A second format can be added later if a concrete reader requires it.

### Extract deterministic XML generation

Implementation inspection found that `scripts/build-public-preview.ts` copies cached discovery files, including the old Atom feed. Both normal generation and lossless preview must use the same serializer: preview regenerates Atom from its staged public manifest while retaining its lossless article payloads. Sitemap and robots copying remains unchanged. Otherwise local preview would exercise stale feed behavior.

Extract feed serialization into a small pure helper accepting published summaries, canonical base URL, and the build timestamp. Preserve existing URL-based feed/entry IDs and existing descending-date article ordering. XML-escape text and attributes, retain `summary || excerpt`, use plain-text Atom summary semantics, and emit no bodies. Include `author/name` as `加七`, `link rel="self" type="application/atom+xml"`, and `link rel="alternate" type="text/html"` pointing to the site.

Use the existing build timestamp for feed `updated`, including empty archives; retain article-date timestamps for entries because the content model does not provide reliable modification dates. This is a documented limitation rather than a new source-metadata migration. Validate output against Atom 1.0 requirements (RFC 4287), including required author inheritance and timestamps. A hand-built pure serializer is sufficient for this small summary schema; no production dependency is planned. Tests should parse the output with a real XML parser, using available tooling or a development-only parser if necessary, rather than relying only on substring checks.

### Declare discovery in generated route metadata

Add the absolute feed declaration through `injectRouteDocument`, ensuring exactly one declaration even if an input shell already contains one. Keep route-specific canonical and Open Graph metadata intact. Inspect the current client metadata updater so SPA navigation retains the declaration without duplicating it. The subscription target is always the configured site feed, independent of the current article or archive filters.

### Add a restrained native footer link

Latest owner adjustment: place the footer link inline immediately after “ECS & Azure” (following the author credit) and remove the reader explanation entirely. Preserve the header link. Use the same separator/wrapping behavior as other footer metadata and retain the 44px link target.

Follow-up requested by the owner: also place a native “RSS 订阅” anchor immediately after “关于” in ordinary public header navigation, while retaining the footer. Reuse navigation styles and allow narrow-screen wrapping if needed rather than clipping or shrinking the navigation text. Verify both links with scoped selectors and native document navigation.

Use the current ordinary public footer for an inline subscription link after the hosting credits, without explanatory text. Reuse existing typography and focus styles. A normal anchor to `/atom.xml` lets users open or copy its address without clipboard permissions or an extra dialog. Explicitly bypass any SPA navigation interception for the feed resource. Keep fullscreen experiments and vendored game files outside the visual change.

### Verify static delivery separately from generation

Use fixture-based XML parsing to check namespace, metadata, escaping, ordering, drafts, withdrawn content, stable IDs, and empty content. Verify generated HTML has one canonical discovery declaration. Against a built local static preview, request `/atom.xml` and confirm it returns XML instead of HTML; check its XML-compatible content type. Browser-check footer navigation, focus, narrow layout, and discovery after SPA navigation. Repository tests establish local behavior only; do not claim production reader interoperability without observing it.

## Risks / Trade-offs

- [Readers see build-level update changes] → Keep existing build timestamp semantics; entry IDs and article timestamps stay stable, and do not claim accurate article modification tracking.
- [Published content can contain unusual XML characters] → Parse fixtures with XML-sensitive characters and multilingual text; reject or normalize XML-forbidden control characters at serialization rather than produce invalid XML.
- [A static server may substitute SPA HTML for the endpoint] → Exercise the actual built artifact over local HTTP, in addition to checking file existence. Report production delivery as unverified until a later authorized rollout.
- [Public shell moves during refactoring] → Resolve current module ownership at implementation time and keep the subscription feature out of owner-only code.
- [Existing readers may cache earlier summaries] → Maintain IDs and endpoint; withdrawal removes content from future feed output but cannot recall copies already fetched by readers.

## Migration Plan

No content migration or endpoint change is required. Implement and validate locally through the ordinary build pipeline. Any later authorized deployment uses the existing verified static-release process; rollback reactivates the previous release. This proposal does not authorize production operations.
