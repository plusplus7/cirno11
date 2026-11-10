## 1. Data Model

- [x] 1.1 Extend shared lab types for descriptions and Markdown page items.
- [x] 1.2 Add runtime validation and normalization for old lab metadata.
- [x] 1.3 Render Markdown page bodies into generated public site data.

## 2. Public UI

- [x] 2.1 Update lab cards to show descriptions and route page items to `/lab/:id`.
- [x] 2.2 Add public `/lab/:id` detail rendering with title, description, image, and HTML body.
- [x] 2.3 Add responsive styles for lab cards and detail pages.

## 3. Admin UI

- [x] 3.1 Add lab form fields for description and Markdown page type/body.
- [x] 3.2 Add edit flow for existing lab entries.
- [x] 3.3 Add live Markdown preview for lab page bodies.

## 4. Verification

- [x] 4.1 Update tests for lab metadata validation and Markdown page rendering.
- [x] 4.2 Run `npm run check`, `npm test`, and `npm run build:static`.
- [x] 4.3 Confirm generated build data can be restored so only intended source changes remain.
