# Reading Radio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. OpenSpec tasks are the completion ledger.

**Goal:** Build and locally run a complete vintage reading-radio experiment on its own branch.

**Architecture:** A pure TypeScript catalogue/journey/state module feeds a lazy React app and native modal reader. Current public JSON and prepared real-photo display copies are read-only inputs. Existing blog/carriage stay independent.

**Tech Stack:** Existing React19, TypeScript, Rsbuild, Vitest, Playwright; no dependencies added.

**Spec:** `openspec/changes/archive/2026-11-09-add-reading-radio-experiment/design.md` and `specs/reading-radio/spec.md`.

## Global Constraints
- Initial public JavaScript≤270000raw bytes; no radio assets on ordinary home requests.
- Published identities/content only; complete articles, no fabricated author voice or photo relations.
- URL state bounded; pocket contains current public identities only; no backend mutation or deployment.
- System fonts;44px controls; keyboard/native dialog focus; reduced motion; mobile without horizontal overflow.

## Review Focus
- Sparse channels and articles longer than available budget must remain truthful (model tests).
- URL corruption, removed content and storage denial must remain usable (model/browser tests).
- Late article responses cannot replace another article or survive modal closure (browser failure/retry checks).
- Prepared photo metadata may be unavailable; captions/navigation remain usable (browser image/data failure checks).
- New lazy entry cannot exceed the nearly-full home JS budget (release verification and request isolation).

## Task1 → OpenSpec1.1
Files: `src/shared/readingRadio.ts`, `tests/readingRadio.test.ts`.
Interfaces: `buildRadioCatalog(data):RadioItem[]`, `composeJourney(catalog,state):Journey`, `parseRadioState(search):RadioState`, `radioSearch(state):string`, `parsePocket(raw,catalog):string[]`.
- [x] Write classification/public-only/budget/rotation/empty/URL/pocket tests; run red; implement model; run targeted green.

## Task2 → OpenSpec2.1
Files: `src/client/reading-radio/ReadingRadio.tsx`, `radio.css`, `src/client/App.tsx`, `publicRouting.ts`, `scripts/generate-route-documents.ts`, `scripts/qa-reading-radio.mjs`.
- [x] Write route/browser expectations first and observe failure.
- [x] Add lazy standalone app, read-only data loader, tuner/duration, current content, journey and searchable full catalogue. Preserve query Back/Forward/reload.
- [x] Verify control behaviour and complete reachability in browser.

## Task3 → OpenSpec2.2
Files: `ContentReader.tsx`, `ReadingRadio.tsx`, browser QA.
- [x] Observe failing full-reader/pocket/share checks before implementation.
- [x] Add validated local pocket, copy/manual URL fallback, native intent-only article/photo modal with abort/retry/identity check and canonical links.
- [x] Verify full content, image failure, keyboard Escape/focus, denied storage/clipboard.

## Task4 → OpenSpec3.1/3.2
- [x] Correct lossless-preview build; run check/full tests/release verifier, desktop/mobile/reduced-motion QA and inspect screenshots.
- [x] Request independent code review, resolve important findings with regression evidence.
- [x] Document run command and evidence; leave127.0.0.1:4177 running, verify direct route. Mark OpenSpec tasks complete only against evidence.

## Execution ledger

Ruling: work on the explicitly requested experimental branch in the current checkout, retaining existing local dependencies and lossless source snapshot; no production operations.
Ruling: OpenSpec design/tasks are authoritative; this file records execution order, not a second specification. User explicitly opted out of approval questions.

Completed: model/route tests red→green; reader browser check red→green; independent original-prefetch reproduction red→green. Full299tests/typecheck/release verification, source-fidelity report, desktop/mobile/failure QA and final independent review pass. Local4177 remains running; source/production operations remain isolated to the experimental branch.
