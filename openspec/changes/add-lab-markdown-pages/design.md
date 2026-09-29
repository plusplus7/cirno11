## Context

Lab entries are currently stored as one JSON array and rendered into generated site data at build time. Admin already has a structured lab list, and Markdown preview/rendering already exists for post editing.

## Goals / Non-Goals

**Goals:**
- Keep lab content in the existing `lab.json` storage path for local and GitHub stores.
- Add Markdown-backed lab pages without adding a runtime Markdown dependency to the client.
- Preserve existing external-link and internal-route entries.
- Make page entries maintainable through the admin UI, including editing and preview.

**Non-Goals:**
- Replacing the blog editor or introducing a separate CMS model.
- Adding media upload for lab images.
- Supporting custom lab page routes beyond `/lab/:id`.

## Decisions

- Store page Markdown in lab metadata. This keeps the content store API unchanged and lets existing save/publish flows handle lab entries.
- Render page Markdown during `generate-public-data`. The public app receives safe HTML, matching blog post rendering and avoiding duplicate client-side sanitization.
- Use `id` as the page slug. Admin continues generating ids from names, and page URLs remain stable when only body or description changes.
- Add editing to the lab manager. Markdown pages need maintenance after creation, and consistent edit behavior also helps external/internal entries update descriptions.

## Risks / Trade-offs

- Existing lab entries lack descriptions -> readers normalize missing descriptions to an empty string, while admin requires descriptions only for new/edited entries.
- Larger lab JSON documents from Markdown bodies -> acceptable for lightweight lab pages; if content grows significantly, migrate pages to separate Markdown files later.
- Route conflict with `/lab` list -> `/lab/:id` is handled only after the exact `/lab` route and only for enabled page entries.
