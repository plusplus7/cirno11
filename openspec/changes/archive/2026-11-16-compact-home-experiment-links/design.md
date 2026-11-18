# Design

## Context

Home.tsx currently has two `carriage-entry-link` paragraphs and then a three-link `home-archive-nav`. The hero carriage entrance and both lazy experiment routes already work. See proposal.md for intent.

## Goals / Non-Goals

Use small SVG/CSS artwork consistent with the site's ink, paper and accent tokens. Preserve archive navigation, hero artwork and experiment implementations. No raster assets, motion library or new dependencies.

## Decisions

- Add a focused `HomeExperimentLinks` component inside archive navigation, after “关于我”. Remove the two paragraphs. Keep a single paired icon group at the right; narrow screens use compact gaps and wrapping when required.
- Use a 32px side-view carriage with windows, wheels and restrained rocking, and a 32px radio with antenna, speaker and pulsing signal lines. Each link has a 44px target, an experimental aria-label and a visible CSS tooltip on hover/focus. SVGs are decorative to assistive technology.
- Use existing SiteLink navigation so click/Enter use existing SPA routes and modified clicks preserve native behavior. No intent prefetch is added for these icons.
- IntersectionObserver and document visibility control animation play state; CSS reduced-motion disables animations. The component starts paused until visible. Animate transforms/opacity only, using current site colors and no layout changes.
- Verify rendered link structure first, then exercise the built homepage for motion sampling, focus labels, 390px layout, routes/back, reduced motion and offscreen/hidden pauses. Check initial resource isolation using actual requests.

### Production-content byte gate

The first production candidate exceeded the unchanged 270,000-byte initial-JS gate by 21 bytes because the latest production manifest differs from the local snapshot. Activation was blocked. Shorten redundant internal SVG/CSS class prefixes consistently, preserving artwork, semantics and animation; re-run tests and production-content build/release verification before activation. Do not raise the budget.

## Risks / Trade-offs

- [Icon-only destinations are less obvious] → Visible hover/focus experiment names and accessible labels.
- [Bottom navigation can wrap] → Compact responsive gaps and a paired group with no horizontal overflow; inspect desktop/mobile captures.
- [Motion could distract] → Small amplitude, visibility gating and reduced-motion support.
