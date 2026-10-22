# QA Notes

## Automated Checks

- `npm run check`
- `npm test`
- `npm run build:static`

After a static build, confirm `dist/data/manifest.json` has `version: 2`, a validated `home` model, and no post `html`; every manifest slug has a matching payload and route document containing `data-prerendered-article`. Run `node --import tsx -e "import('./src/server/publish/publishService.ts').then(({verifyRelease}) => verifyRelease('./dist'))"` to check article bodies/headings, assets, public bundle isolation, responsive images, and performance budgets.

The accepted 2026-07-29 preview baseline and result are:

- Public business JS: 70.7 kB raw / 23.3 kB gzip before; 62.4 kB raw / 22.3 kB gzip after.
- Admin workspace: 24.0 kB raw / 6.8 kB gzip in an asynchronous chunk.
- React vendor JS: unchanged at 189.1 kB raw / 59.8 kB gzip.
- Home image: 616 kB single JPEG before; 40–44 kB at 480px in WebP/AVIF, with a 291 kB optimized JPEG fallback.

## Manual Checks

- Open `/blog` and confirm published posts are sorted newest first.
- Configure an article cover and confirm it appears on Home, Blog, and the article header at desktop/mobile sizes, including static route HTML. Verify a broken cover is removed without blocking reading; articles without a cover should not add empty placeholders.
- Open `/` and confirm recent writing, rediscovery, photography, Lab, statistics, keyboard focus order, and any section-specific empty states.
- Search for a title/tag/body term, confirm the loading state and visible safe highlights, open a direct `?q=&tag=&year=&month=` URL, and confirm Back/Forward restores filters.
- Open an article and confirm its body loads, related/adjacent links work, and its raw route HTML contains metadata plus a readable sanitized body before JavaScript.
- On a long article, confirm desktop/mobile outline behavior, direct heading fragments, active section, progress, reduced motion, code and heading-link copying, focused-image Escape/focus restoration, and no document-level overflow from code/tables.
- Open an unknown path and confirm a not-found page appears instead of the homepage.
- Confirm unpublished drafts do not appear in `/blog` or `/blog/:slug`.
- Open `/photos` and confirm photo date grouping and location labels.
- Open `/lab` and confirm external and internal panels navigate correctly.
- Open `/plusplus7_admin_portal`, sign in, save a draft, confirm Markdown previews live while editing, and trigger publish.
- In `/plusplus7_admin_portal`, confirm the header action returns to `/`, the post library can be hidden and shown, and the editor/preview columns remain usable on desktop and mobile-width layouts.
- In photo management, upload a photo larger than 20MB but smaller than 100MB, confirm no `413` occurs, and confirm original and thumbnail references are saved.
- In photo management, add a blob-scoped Azure SAS with `sr=b`, `sp=r`, and `spr=https`; confirm metadata keeps the exact URL, only the 800px WebP is written below `LOCAL_MEDIA_ROOT`, gallery/home use it, and the focused view requests the Azure original.
- Rotate only the SAS query for the same blob and confirm the photo ID and WebP are reused. Then replace the blob path and confirm the WebP is regenerated while the photo metadata fields remain stable.
- Delete an Azure-backed WebP and publish again; confirm the build restores it without persisting the original. Repeat with an expired/unreachable URL and confirm the error is redacted and the previously active release remains active.
- Confirm an expired, over-permissioned, account/container-scoped, redirected, or non-image Azure reference is rejected without displaying or logging `sig` or the complete query string.
- Break an Azure-backed thumbnail request in the browser and confirm cards try the original once, then show the stable unavailable state if that also fails; confirm no anonymous write API is called.
- In photo management, delete a photo metadata row and confirm the list persists after reload.
- In lab management, add external and internal items through the form, delete an item, and confirm the list persists after reload.
- Stop a build midway or force a missing `index.html` and confirm the previous release remains active.
- Trigger publish and confirm pending state polls to success/failure, bounded logs are visible, release history identifies the active version, and rollback switches only to a verified version.
- Confirm expired sessions return to sign-in, logout clears the session, failed logins are throttled, and cross-origin/CSRF-less mutations are rejected.
- Confirm public routes do not request the async admin chunk and the admin route shows loading/retry behavior before loading the owner workspace.
