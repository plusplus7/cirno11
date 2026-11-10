# Proposal

## Why

The deployed homepage downloads about 22.1 MB because an article card requests a 21.8 MB original cover. The carriage cold load requests about 2.7 MB across 40 requests, with serial module discovery and nonessential artwork competing with the first scene. Optimize these measured paths and have the dedicated SRE deploy and verify the complete change in production.

## What Changes

- Generate bounded responsive article-cover derivatives for home/list/article presentation, retaining original content and image references.
- Make the homepage hero and carriage opening artwork discoverable earlier and prioritize the first visible scene over decorative later states.
- Replace the full-frame carriage blink download with a registered eye patch; defer later landscapes and right-size oversized props/textures without changing the illustration or interactions.
- Allow limited carriage prefetch after deliberate entrance hover/focus, subject to connection preferences; initial homepage visits remain isolated from room assets.
- Add reproducible cold/warm/direct-entry/SPA-entry performance measurements and release budgets, alongside visual/content regressions.
- Have SRE enable verified HTTP/2 and explicit safe cache policies, preserve existing gzip, deploy the application and immutable static release, perform public browser acceptance, and retain application/configuration/static rollback.

## Capabilities

### New Capabilities

None. Extend the existing public presentation and publishing capabilities.

### Modified Capabilities

- `public-personal-site`: Responsive cover delivery, earlier critical-resource discovery, staged carriage loading, intent-gated prefetch, and measurable loading budgets while retaining the editorial homepage and existing carriage behavior.
- `static-publish-deploy`: HTTP/2/static cache policy and performance-verified SRE activation with complete rollback and public acceptance.

## Impact

- Public build/preview generation, cover metadata/renderers, route HTML, homepage entrance, carriage assets/loading lifecycle, performance and browser verification.
- nginx TLS/HTTP configuration, generated-asset cache headers, production build/source synchronization and SRE release evidence. Preserve owner authentication/CSRF, API loopback binding, upload limit, media, production content and map persistence.
- The deployed `add-experimental-train-carriage` change is the behavioral baseline even though it is not archived. This change must not undo its visual/interaction corrections.
- No framework migration, content rewriting, artwork redesign, DNS/CDN migration, new paid service, or speculative general bundle rewrite. CDN selection can follow a separate regional investigation.
