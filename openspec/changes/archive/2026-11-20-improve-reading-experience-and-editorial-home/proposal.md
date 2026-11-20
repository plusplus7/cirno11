## Why

The preview branch now makes the archive searchable and publishable with route-specific metadata, but the home page still behaves like a static directory and long articles lack navigation and reading aids. Article route documents also contain metadata but not the article body, so first paint and no-JavaScript readability remain weaker than a true static blog.

## What Changes

- Turn the home page into an editorial overview with recent writing, a historical rediscovery item, photography highlights, Lab highlights, archive statistics, and useful empty states.
- Add generated table-of-contents data, stable heading anchors, reading time, word count, reading progress, copyable heading links, and previous/next/related context to long-form articles.
- Add accessible copy actions for code blocks and focused image viewing for article images, while preserving readable mobile overflow for code and tables.
- Improve search-result feedback with a loading state and visible query highlighting without changing the existing URL-addressable filter contract.
- Render published article metadata and sanitized body content directly into each static route document, then let React hydrate/enhance the same content without a blank-body loading phase.
- Split the public application and owner admin workspace into separate lazy-loaded bundles so public visitors do not download editor and release-management code.
- Optimize the large home visual and content imagery into responsive modern formats with explicit dimensions and lazy-loading outside the initial viewport.
- Treat `improve-blog-discovery-admin-and-publishing` as a prerequisite and preserve its manifest, article payload, security, publish, and rollback contracts.

## Capabilities

### New Capabilities

- `article-reading-experience`: Long-form article navigation, progress, reading metadata, heading and code actions, image focus, and accessible responsive behavior.
- `editorial-home`: A generated, content-driven home overview that surfaces current and historical writing, photography, Lab work, and archive identity.

### Modified Capabilities

- `public-personal-site`: Home and article routes become content-rich progressive-enhancement experiences instead of fixed navigation tiles and client-only article bodies.
- `static-publish-deploy`: Static article route documents include verified sanitized article content and remain compatible with client hydration and immutable releases.

## Impact

- Public React component boundaries, routing, article DOM enhancement, home layout, accessibility behavior, and responsive CSS.
- Generated manifest/article payload fields for headings, reading statistics, home selections, and responsive image metadata.
- Static route document generation and release verification of pre-rendered article bodies.
- Rsbuild entry/chunk boundaries so the owner workspace loads separately from public pages.
- Image build assets and photography/article rendering behavior.
- Automated static-output, public-routing, reading interaction, accessibility, performance-size, and browser QA coverage.
