# Proposal

## Why

The archive spans writing, photography, travel, and games, but its current section lists do not convey the owner's personal world. Add an optional train-carriage experience that exposes those collections through immediately clickable objects, without movement controls or a longer path to content.

## What Changes

- Add an experimental `/lab/carriage` entry to the existing blog and Lab; retain the current home and canonical content routes.
- Compose a fixed-view red-wolf train compartment seen obliquely from the opposite passenger seat from a static interior and locally animated scenery. Allow subtle horizontal/vertical carriage sway; users never walk or drive to content.
- Provide four labeled containers: bookshelf, photo wall, game console with scattered cartridges, and globe. Omit the attic; older articles belong on lower bookshelf shelves.
- Open the bookshelf into stacked books with readable spine titles on the left and the selected existing article body on the right.
- Unfold the photo wall into a spread of published photographs labeled with their existing date and location; activating a photo enlarges it.
- Present existing game/Lab items as scattered selectable cartridges, respecting their configured destinations.
- Unfold the globe into a standard Mercator world map with clickable points referencing existing published articles or photos. Geographic curation adds only placement/reference metadata, not new travel narratives or duplicate content.
- On detected mobile access to the experiment, show a small dismissible notice linking to the existing blog. Defer a dedicated mobile carriage layout.
- Lazy-load experiment assets and behavior so ordinary blog visits do not pay for the scene.

## Capabilities

### New Capabilities

- `train-carriage-experience`: Optional scene navigation, layered motion, container views, reference-based map aggregation, and mobile notice.

### Modified Capabilities

- `public-personal-site`: Expose the experimental entry and explicitly scope the initial desktop-layout exception to the carriage route while retaining responsive behavior for the existing blog.

## Impact

- React public routing/shell and asynchronous experiment module; scene assets, styles, and loading/error states.
- Shared public content references and minimal validated geographic placement metadata; build-time resolution against published content.
- Static route generation and release checks for the new experiment entry.
- Existing Markdown, article payloads, photography media, and enabled Lab destinations remain the content source. No Astro migration, live AI dependency, generated travel content, production deployment, or article-experiment embedding implementation in this change.

## Revision — 2026-11-05

- The character is the owner's red wolf, not a fox. Use `~/OneDrive/Furry/ai稿子/GPT.png` and `~/OneDrive/Furry/设定书/加七设定-中文.pdf` as identity authorities.
- Replace the flat front-wall composition with an oblique side-window compartment: the visitor sits across the table from the character and sees a larger scenic window.
- Local acceptance previews must preserve original published article HTML, images, links, and media URLs verbatim rather than converting HTML into text-only Markdown.
