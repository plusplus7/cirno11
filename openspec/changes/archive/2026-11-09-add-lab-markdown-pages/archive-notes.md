# Archive alignment — 2026-11-09

This delta extends the accepted structured management baseline without discarding the earlier photo-thumbnail change's remaining profile JSON validation/formatting behavior.

- Existing photo management and structured deletion remain unchanged.
- Lab controls support external links, internal routes, and Markdown pages, including creation, editing, deletion, and an unpublished Markdown preview.
- Profile JSON parsing/formatting/save scenarios are carried forward; raw JSON is not a requirement for structured photo or Lab operations.
- Verified against `LabManager` and `JsonManager` in `src/client/AdminApp.tsx`. This alignment changes specifications only and does not complete or accept the pending Azure SAS deployment work.
