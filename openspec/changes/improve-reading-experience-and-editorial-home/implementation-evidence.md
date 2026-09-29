# Implementation Evidence

## Automated verification

- `npm run check`: passed.
- `npm test`: 10 files and 58 tests passed.
- `npm run build:static`: passed.
- `verifyRelease('./dist')` through `node --import tsx`: passed.
- Generated manifest, 34 article payloads, 34 route directories, and 34 search entries have matching published slugs; manifest post summaries contain no `html` or `body`.
- Static route regression covers literal dollar sequences so route injection cannot mutate formulas such as `$$`.

## Performance comparison

- Public business JS: 70.7 kB raw / 23.3 kB gzip baseline; 62.4 kB raw / 22.3 kB gzip final.
- React vendor JS: 189.1 kB raw / 59.8 kB gzip unchanged.
- Owner workspace: 24.0 kB raw / 6.8 kB gzip async-only; owner UI marker strings occur only in that async chunk.
- CSS: 21.2 kB raw / 5.1 kB gzip baseline; 27.2 kB raw / 6.2 kB gzip final after home/article components.
- Home visual: 616,037-byte JPEG baseline; 40,208-byte 480px WebP, 43,679-byte 480px AVIF, and 291,095-byte optimized JPEG fallback.
- Static article route documents: 55,662 bytes metadata-only baseline; 282,457 bytes final with sanitized readable bodies.

## Deferred external checks

- In-app browser control is not callable in the current session, so tasks 4.8, 6.6, 8.3, and 8.4 retain their unchecked browser-interaction portions.
- The configured GitHub source still needs the malformed original date corrected through an authorized owner write.
- Preview release activation and rollback are not run implicitly because they change external release state; task 8.7 remains unchecked.
