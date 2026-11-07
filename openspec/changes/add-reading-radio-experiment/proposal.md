# Proposal

## Why

The carriage makes a personal archive feel inhabited, but its objects still ask visitors to decide where to look. This experiment explores a different entry: tune an interest and available reading time, then receive a finite, transparent sequence of actual writing and photography, with every title directly reachable.

## What Changes

- Add `/lab/reading-radio`, an independent reading-radio experiment on `experiment/reading-radio`.
- Compose deterministic journeys from the complete published archive using theme, estimated text-reading minutes and an edition counter. Expose why each item belongs and keep a complete searchable catalogue.
- Offer a tactile vintage tuner, immediately visible content, article/photo reading, shareable journey URLs and a browser-local reading pocket.
- Reuse authentic published photographs and carriage-era materials; provide accessible controls and a usable narrow-screen layout.
- Add a discreet Lab/home experiment entry and static direct-route output. Keep the experiment lazy and run locally; no production deployment.

## Capabilities

### New Capabilities
- `reading-radio`: published-content journey composition, tuning, direct reading, sharing, local pocket and accessible experimental presentation.

### Modified Capabilities
None. Existing canonical blog, owner management and carriage behavior remain intact.

## Impact

React/TypeScript/Rsbuild only; no new dependency, remote AI service, audio service or backend write. Adds a lazy client module, pure content/state model, route recognition/static document, targeted tests and local QA/run instructions. Published HTML and source media remain unchanged.
