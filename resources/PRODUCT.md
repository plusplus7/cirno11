# Product Notes

- Personal site for `plusplus7 / 加七`.
- Public areas: home, blog archive, photo archive, lab links, and about page.
- Blog posts and photos shown to visitors must be published content only.
- Blog detail pages render Markdown as HTML and keep posts ordered newest first in archive views.
- Visitors can search published article text, browse year/month archives, share tag/search filters, and follow adjacent or related article links.
- Public builds provide article-specific metadata, canonical URLs, sitemap, robots policy, Atom feed, explicit 404 output, and independently loaded article payloads.
- The home page is an editorial overview with recent writing, deterministic archive rediscovery, photography and Lab highlights, public counts, and section-specific empty states.
- Article pages include stable heading links, desktop/mobile outlines, reading progress, word count and reading time, code and heading-link copy actions, focused image viewing, and contained technical content.
- Search keeps query/tag/year/month URLs shareable while showing index loading and safely highlighted matches.
- Published article route HTML contains a readable sanitized body before JavaScript; client enhancement replaces it only after the matching payload is ready.
- Admin area is owner-only and supports sign-in, Markdown preview, draft editing, local photo upload, Azure Blob SAS photo references, and publish triggering.
- Azure-backed photography keeps the original in Azure and stores only a deterministic 800px WebP thumbnail on the site host. The SAS URL is public content: gallery and home cards prefer the local WebP, while the focused view loads the Azure original.
- If an Azure-backed thumbnail cannot be displayed, public cards try the original once and then settle on an unavailable-image state without requesting a server-side write.
- Post editing includes summary and cover metadata, validated identity updates, unsaved-change protection, publish logs, release history, and rollback.
- Publishing creates a verified static release before switching the active release.
- Public visitors do not load the owner editor/release workspace; it is fetched as an asynchronous admin-only bundle.
