# Implementation evidence

## Delivered

`HomeExperimentLinks` replaces the two long homepage experimental paragraphs with a paired carriage/radio SVG group immediately after the three archive links. SiteLink preserves both destinations and modified-link navigation. Each 32px drawing has a 44px target, an experimental accessible name and a visible hover/focus label. Existing site ink/paper/accent colors and focus styles are reused. The hero carriage entrance is unchanged.

The carriage rocks subtly while its rails move; the radio dial tunes while signal arcs pulse. IntersectionObserver and document visibility pause motion; reduced-motion CSS removes animation. SVGs are inline and the component imports only React/navigation, with no experiment code/art dependency.

## Evidence on 2026-11-16

- TDD: the rendered-home regression first failed with only `/blog`, `/photos`, `/about` in archive navigation. After implementation it passes with both named SVG destinations and without either long sentence; hero entry presence is also checked.
- Targeted tests: `tests/homeExperimentLinks.test.ts` and `tests/discovery.test.ts` — 2 files / 5 tests passed.
- `npm run check` passed; `npm test` — 57 files / 475 tests passed on Node 22.12.0.
- Full 36-article preview build passed using `output/carriage/curation/20261113-map-fix/snapshot`; `verifyRelease("dist")` passed, including initial JS/hero budgets. The tracked generated manifest has no diff.
- `scripts/qa-home-experiment-links.mjs` passed at 1440/390px: both links retain 44px targets and visible focus/name; sampled carriage transform/radio opacity change over time; offscreen animation pauses; reduced-motion removes animation; no room-art requests before entry; both Enter destinations and Back return work. Hidden-document gating was exercised through a controlled hidden-property/visibilitychange event, not an OS tab-background test.
- The first browser harness run checked the carriage outline after moving focus to radio; inspection identified the inactive-element assertion. The harness now focuses each link before checking its outline; no product change was needed for that test correction.
- Product/QA resources document the final behavior and verification command. The local preview at `http://127.0.0.1:4177/` serves the rebuilt site. No production operations were performed.
- Final complete formatting check, whitespace check and `openspec validate compact-home-experiment-links --strict` passed. Desktop/mobile viewport captures were inspected, including visible labels and the final navigation placement; the five entries fit on one line at 390px. Reduced-motion captures and the browser result are retained alongside them.

Private build/test logs and captures live under `output/home-icons-*.log` and `output/home-experiment-links/`.

## Owner-authorized production deployment

The owner subsequently requested deployment. The SRE agent constructed a scoped eight-file overlay on actual production source/content and retained the current owner map, environment and content. The first production-content build exposed 270,021 initial JS bytes (21 over the unchanged 270,000 gate), so activation was blocked. Redundant internal icon class prefixes were shortened consistently in component/CSS/tests/QA; appearance and behavior remained unchanged. Targeted tests, types, local browser acceptance and all 475 tests passed again. The production rebuild passed with 189,070 + 80,848 = 269,918 bytes. No gate was relaxed.

At `2026-11-16T10:09:28.292Z`, guarded activation selected `/var/www/cirno11/releases/20261116-rss-home-icons-dirty`. Previous `/var/www/cirno11/releases/20261115-160125` is the rollback target. Production comparison preserved all 37 article payloads byte-for-byte, all 12 photographs, owner/public map and scene, apart from normal manifest generation/date rollover. Only the eight approved build/frontend source files were updated persistently; app dist was synchronized and API health verified. Six retained releases remain available; guestbook/nginx were unchanged.

Independent main-agent public Chromium runs passed at 1440/390px after activation: both icon motion samples, accessible focus labels, targets, reduced motion, offscreen pause, controlled document-hidden pause, both Enter destinations and Back navigation, and no room-art requests before entry. Public RSS/header/footer checks also passed with 37 Atom entries, canonical self link, `text/xml`, one raw-HTML discovery declaration, native header/footer XML navigation and the compact footer. Production desktop/mobile icon/header/footer screenshots were visually inspected. Artifacts: `output/deploy/20261116-rss-icons-public-main/{icons,feed}/result.json`, associated PNGs/scripts/logs; SRE candidate/content/activation reports under `output/deploy/20261116-rss-home-icons-dirty/`.

Actual operations, persistent-source verification and guarded rollback are documented in [the production deployment record](../../../../resources/DEPLOY_2026-11-16_RSS_HOME_ICONS.md).
