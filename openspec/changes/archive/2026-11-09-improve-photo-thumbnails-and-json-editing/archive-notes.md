# Archive alignment — 2026-11-09

The original proposal/design describe the earlier raw-JSON photo and Lab interface. The current main specification already includes the later multipart-upload and structured-list change. This archival delta preserves that accepted baseline instead of restoring the superseded interface.

- Photography CRUD keeps multipart transport, metadata update/delete, and the configured large-photo upload scenario while requiring a preserved original plus a separate compressed thumbnail.
- Photo/Lab management keeps the current structured photo list/delete and Lab list/add scenarios. JSON parsing, formatting, and save validation remain applicable to the profile-content editor; they do not require raw JSON editors for photo or Lab operations.
- The later `add-lab-markdown-pages` delta carries this JSON behavior forward while extending structured Lab management with editing and Markdown preview.
- Source verification: `src/client/AdminApp.tsx` uses `PhotoManager`, `LabManager`, and an About-only `JsonManager`; no implementation or historical proposal/design was changed for this alignment. Pending Azure SAS work is not accepted by this archive.
