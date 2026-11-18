# Proposal

## Why

The blog already generates an Atom summary feed, but readers have no visible subscription entry or HTML feed discovery declaration. The generated feed also lacks required author metadata, so the existing subscription foundation needs to be made complete and discoverable.

## What Changes

- Keep `/atom.xml` as the canonical subscription endpoint and complete its Atom 1.0 metadata, including author, self link, and website link.
- Preserve published-article summaries, canonical article URLs, stable entry identities, and newest-first ordering; support an empty archive.
- Add native “RSS 订阅” links immediately after “关于” in ordinary header navigation and after “ECS & Azure” in the compact footer, without explanatory text.
- Declare the Atom feed in generated public HTML so readers can discover it from the blog URL.
- Verify XML semantics, publication filtering, direct static delivery, and accessible desktop/mobile subscription navigation.

## Capabilities

### New Capabilities

- `blog-feed-subscription`: Standards-compliant public Atom summary delivery, automatic discovery, and reader-facing subscription navigation.

### Modified Capabilities

None. This capability refines the broad discovery-artifact commitment in the active `improve-blog-discovery-admin-and-publishing` change without editing its pending artifacts.

## Impact

- Affects `scripts/generate-public-data.ts`, shared feed-generation helpers, `src/shared/routeDocuments.ts`, the ordinary public shell/footer, and focused verification.
- Reuses `PUBLIC_BASE_URL` and the existing static build/release pipeline. No new runtime API or service is needed.
- Existing `/atom.xml` consumers retain the same endpoint and article IDs. No source-content migration is required.

## Non-goals

- RSS 2.0 output at `/rss.xml`, full-text feeds, per-tag feeds, photography feeds, email delivery, subscriber accounts, or subscription analytics.
- Production deployment, nginx changes, or changes to fullscreen experimental layouts and standalone games.
