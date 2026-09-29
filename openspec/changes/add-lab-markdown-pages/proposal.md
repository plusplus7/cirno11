## Why

The lab page currently only works as a link gallery, so small experiments that need explanatory content must live somewhere else or be linked externally. Adding Markdown-backed lab pages lets the owner publish lightweight project pages from the same admin workflow used for articles.

## What Changes

- Add a required description field for newly created lab items and show it below the title on public lab cards.
- Add a new Markdown page lab item type with an automatically generated public route at `/lab/:id`.
- Let the admin create and edit lab items, including Markdown body editing with live preview for page items.
- Generate rendered HTML for lab Markdown pages during static site generation.
- Preserve existing external-link and internal-route lab item behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `public-personal-site`: Lab entries can include descriptions and Markdown-backed detail pages.
- `admin-content-management`: Lab management supports item descriptions, Markdown page creation/editing, and live preview.
- `github-content-store`: Lab metadata schema stores page Markdown content and remains compatible with GitHub/local JSON storage.

## Impact

- Shared lab TypeScript types and runtime validation.
- Admin lab manager UI and preview state handling.
- Static data generation for lab Markdown HTML.
- Public lab list and `/lab/:id` route rendering.
- Focused tests for lab metadata validation and Markdown rendering.
