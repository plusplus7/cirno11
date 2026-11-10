# 沿途阅读电台实验

Experiment branch: `experiment/reading-radio`, based on `ab5ee19`. Local entry: <http://127.0.0.1:4177/lab/reading-radio/>. This experiment is not deployed to production or merged into master.

## Intent and decisions

The carriage makes the archive feel like a lived-in place. This alternative turns a visitor's interest and available time into a finite journey through real writing and photography. Tuning, transparent selection reasons, complete titles, one-step reading, a shareable programme and a local pocket replace spatial hunting. No generated author voice, live AI or audio is claimed.

Four channels cover the complete archive. Specific technical title/tag evidence outranks historical generic Life tags. Five/fifteen-minute limits count whole-article estimates only; photographs are counted separately. If nothing fits, the shortest article is retained with an explicit overrun message. Unlimited plus the searchable complete catalogue retain every published identity. Edition rotation is deterministic; URLs restore channel/time/edition/current item, including browser history.

Material direction: pine-green enamel, walnut radio cabinet, brass dial and warm reading paper; local system Songti/Iowan fonts. Desktop uses three internally scrolling panels. Mobile condenses the tuner so content begins within the first screen; short desktop viewports keep the footer visible. No autoplay or remote font/image generation dependency.

## Local run

Use the actual read-only public snapshot pipeline so embedded data, public manifests and generated photo/cover assets match:

```sh
npm run build:public-preview -- output/carriage/public-snapshot
npx rsbuild preview --host 127.0.0.1 --port 4177
```

The snapshot is fetched from the public blog only when absent. No owner credentials or running API is needed. Article inline images and original photographs retain their genuine public URLs and depend on their original network availability. Prepared carriage photo copies serve the preview without loading room art. No original is requested merely because a preview is missing; opening the original is an explicit action. Close/retry/canonical archive links remain available on failure.

The server serves the built `dist/`; rebuild after source changes. Stop it with Ctrl-C in its terminal. The agent leaves port4177 running on delivery.

## Code and verification

- `src/shared/readingRadio.ts`: pure inventory/classification, time budget, deterministic rotation and bounded URL/pocket parsing.
- `src/client/reading-radio/`: lazy app, native full-content dialog and scoped material styles.
- `tests/readingRadio*.test.ts`: public-only content, sparse/long budgets, full inventory, rotation, invalid state and route tests.
- `scripts/qa-reading-radio.mjs`: tuning/keyboard, URL/back/reload, persistent pocket, full reader/focus, catalogue/share, mobile screenshots.
- `scripts/qa-reading-radio-failures.mjs`: no original before intent, optional metadata failure, short viewport, first-screen mobile content, manifest/article retry, corrupt/denied storage, denied clipboard, original-photo intent, empty inventory and home isolation.

```sh
npm run check
npm test
node scripts/qa-reading-radio.mjs
node scripts/qa-reading-radio-failures.mjs
npx tsx -e 'import {verifyRelease} from "./src/server/publish/publishService.ts"; verifyRelease("dist").then(()=>console.log("release verified"))'
openspec validate add-reading-radio-experiment --strict
```

Browser scripts default to4177; override `QA_BASE_URL` when needed. `output/reading-radio/` retains arrival/technical/mobile captures and a source-fidelity report (ignored local artifacts). The photo-modal test intercepts the genuine original URL with the same photograph's prepared bytes to verify the intent/focus/error path without making a full-resolution quality or transfer benchmark claim.

Native dialog provides Escape/focus containment; article fetches abort on close, validate payload identity and retain the unchanged published HTML. Pocket only stores current public IDs under `plusplus7.reading-radio.pocket.v1`; blocked storage remains session-only with feedback. Share exposes a selectable URL when clipboard access fails. No API mutation, telemetry or content rewriting.

## Acceptance record

OpenSpec: `openspec/changes/archive/2026-11-09-add-reading-radio-experiment/`. Brainstorm alternatives and builder decisions live in its design; implementation order is linked from `docs/superpowers/plans/2026-11-08-reading-radio.md`.

Fresh verification retains36 article bodies,97 inline-image references and11 photo metadata records unchanged. Initial home JavaScript is269,949raw bytes, below270,000; radio code/styles remain async and ordinary-home browser requests exclude them. Independent design review found no blocking ambiguity; code review identified and then cleared original-image prefetch, short-screen clipping, pocket feedback and slider labels. No mandatory finding remains.
