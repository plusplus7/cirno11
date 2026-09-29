## Why

The personal site can publish and display its archive, but visitors have limited ways to discover older content and search engines receive only a generic SPA shell. The owner workflow also lacks strong content validation, safe post renaming, durable publish feedback, and rollback controls, making continued maintenance riskier as the archive grows.

## What Changes

- Add build-time article search, year/month archives, shareable tag filters, previous/next navigation, and related-post suggestions.
- Generate route-aware SEO metadata, canonical URLs, Open Graph data, `sitemap.xml`, `robots.txt`, and RSS/Atom output, with an explicit not-found experience for unknown public routes.
- Split public index data from full article bodies so non-article routes do not load the entire archive.
- Complete the post editing model with summary and cover fields, validated dates and slugs, duplicate detection, safe slug/date renaming, unsaved-change protection, and clearer save failures.
- Harden owner authentication with production configuration validation, expiring sessions, timing-safe signature checks, login throttling, security headers, CSRF-aware mutation protection, and a visible logout action.
- Make publish jobs observable and durable enough to survive UI reloads, poll to completion, retain build logs and release history, perform stronger release verification, support rollback, and apply a release retention policy.
- Add content and release integrity checks for invalid dates, duplicate slugs, draft leakage, missing public assets, and malformed managed metadata.
- Deliver and verify all implementation work on the `preview` branch before any production integration.

## Capabilities

### New Capabilities

- `public-content-discovery`: Build-time search, archive browsing, related navigation, route-aware metadata, feeds, sitemap output, and public data partitioning.
- `owner-access-security`: Production-safe owner authentication, session expiry, login abuse controls, mutation protection, and security headers.

### Modified Capabilities

- `public-personal-site`: Public blog routes gain shareable filters, archive and related navigation, explicit not-found behavior, and per-route content loading.
- `admin-content-management`: The editor gains complete metadata fields, validation, safe rename behavior, unsaved-change protection, logout, and durable publish feedback.
- `github-content-store`: Content writes gain schema validation, duplicate protection, conflict-aware updates, and safe old-path cleanup when a post identity changes.
- `static-publish-deploy`: Publication gains durable job and release records, stronger verification, polling, logs, retention, and owner-triggered rollback.

## Impact

- Public React routing, blog listing/detail UI, generated site-data format, HTML generation, and static assets.
- Admin React forms, API client behavior, authentication/session middleware, content validation, and post update endpoints.
- GitHub and local content stores, release filesystem layout, publish service state, and nginx/security configuration.
- OpenSpec contracts and automated coverage for public routes, generated artifacts, content integrity, authentication, publishing, and rollback.
- The implementation may add focused dependencies for schema validation, security middleware, search indexing, or HTML prerendering after evaluating bundle and operational cost in the design.
