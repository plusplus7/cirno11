# Preview Baseline

Recorded on 2026-07-29 from branch `preview` before this change's application code was added.

- `npm run check`: passed.
- `npm test`: 10 files and 48 tests passed.
- `npm run build:static`: passed.
- Public application JS: 70.7 kB raw / 23.3 kB gzip.
- React vendor JS: 189.1 kB raw / 59.8 kB gzip.
- Public CSS: 21.2 kB raw / 5.1 kB gzip.
- Home presentation JPEG: 616.0 kB.
- Manifest: 28,789 bytes; search index: 155,955 bytes; all article payloads: 219,133 bytes.
- Generated article route documents: 55,662 bytes total; largest observed route document: 1,818 bytes (metadata-only baseline).

The carried source audit confirms `202102.DoubleEntryBookkeeping` is still normalized from malformed GitHub frontmatter by the compatibility reader to `2021-02-17`. The external source repository remains the authority and was not modified implicitly; correction remains a delivery prerequisite when that source is writable.

The standalone `verifyRelease('./dist')` one-liner could not open the `tsx` IPC socket under the workspace sandbox (`listen EPERM`). Equivalent release-verification paths remain covered by the passing publish tests and will be rerun in the final preview-release environment.
