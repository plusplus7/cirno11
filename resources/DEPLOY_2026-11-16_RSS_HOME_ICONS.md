# 2026-11-16 RSS and homepage experiment icons

Status: deployed following the owner's explicit “部署上线” authorization. Current release is `/var/www/cirno11/releases/20261116-rss-home-icons-dirty`, activated at `2026-11-16T10:09:28.292Z` (18:09:28 +08:00). Previous active release `/var/www/cirno11/releases/20261115-160125` remains verified and available for guarded rollback.

## Scope and source fidelity

This is a dirty-worktree deployment based on repository HEAD `e1eb8b85019c92560dcaff5d885655d4d9fc2629`, not a clean commit release. It ships the complete Atom summary metadata/discovery, header RSS after “关于”, compact footer RSS after “ECS & Azure” without explanatory text, and small animated carriage/radio links beside homepage archive navigation.

The exact live production application was copied to isolated staging at `/var/www/cirno11/staging/20261116-rss-home-icons-dirty/app-candidate`. Its environment, source content, configuration, private owner map and dependency symlink farm were preserved. The six pre-existing overlay paths matched local HEAD before these changes. Only these eight files were installed into the live app:

- `src/shared/atomFeed.ts` (new)
- `src/shared/routeDocuments.ts`
- `scripts/generate-public-data.ts`
- `scripts/build-public-preview.ts`
- `src/client/public/layout/PublicShell.tsx`
- `src/client/public/pages/Home.tsx`
- `src/client/public/components/HomeExperimentLinks.tsx` (new)
- `src/client/styles/public.css`

The final eight-file overlay archive SHA256 is `dc13670486cef1e0acdd2f00aaf8293a0172fc66622c54ddd61c9d11cf471123`. The candidate additionally changed only its generated manifest and public Atom artifact. Those generated source files were not overlaid onto the live app; app `dist` was synchronized to the verified release so direct/static serving and later owner publishing retain the new source behavior.

The build used actual production content: **37 articles and 12 photos**, rather than the older 36-article local preview. All 37 article payloads remain byte-identical to the previous active release. All public manifest semantics match except normal `generatedAt` and `home.dateBasis` rollover from November 15 to November 16. Public map/scene bytes are unchanged. The saved owner map remains `/var/www/cirno11/owner/carriage-map.json`, SHA256 `1a1048f27d5fb4e221918e0d8686e0daed1f1cea3d7505ef5bf486e056669944`; the New Zealand map correction was preserved.

## Operations and verification

SSH preflight used `admin@plusplus7.com`; guarded staging/activation used the existing `root@plusplus7.com` access. Actual server runtime is Node 22.23.4. Both services were active, publish state was succeeded, and approximately 1.4GiB disk was available before staging.

Actual command sequence:

1. Read the actual current pointer, publish ledger, unit and source/content/env/map fingerprints; copy the live app with dependency symlinks preserved. Upload the scoped archive with `scp` and verify its SHA256.
2. Run `runuser -u admin -- env PATH=/var/www/cirno11/node-v22.12.0-linux-x64/bin:/usr/bin:/bin NODE_OPTIONS=--max-old-space-size=384 npm run build:static` in the isolated candidate.
3. Run `verifyRelease()` on the candidate, old release and copied immutable new release, plus source/content/map comparisons before activation.
4. Run `python3 /var/www/cirno11/staging/20261116-rss-home-icons-dirty/transaction.py activate`. Transaction SHA256: `aab86d4443374f7a5e80ef19bbc290fc5fe8a083fd572a3cc65ad3cc92fddd42`. It rechecked all 536 original source/content/env fingerprints, owner map, ledger and current pointer before and after stopping only the API. It backed up the original source/dist/ledger, atomically installed the eight source paths, synchronized app dist, switched `current`, updated the publish ledger and started the API. Loopback session health passed.
5. Re-run active release verification, check public routes/assets/media/feed/session/authorization, and confirm both API/guestbook services active. All six release records were retained; no cleanup, dependency installation, guestbook restart, nginx edit or nginx reload occurred. The API unit remained byte-identical.

The first staging preparation stopped before any live mutation because server Python 3.6 lacks `tarfile.extractall(filter=...)`; it resumed using an explicit allowlist of regular, path-safe archive members after rechecking guards. The first production-content build was correctly rejected at **270021 bytes** of initial JavaScript against the unchanged **270000-byte** gate. The main implementer shortened redundant internal icon class prefixes consistently in component/CSS/tests/QA, preserving behavior. Only those two candidate source files were refreshed. The subsequent production build passed at **269918 bytes**: `lib-react.8d7c69c7.js` 189070 bytes plus `index.6d3f5ec6.js` 80848 bytes. No budget or acceptance threshold was relaxed.

Local typecheck, formatting and 57-file/475-test validation passed. Production static build and release verification passed. Public HTTP verification made 21 successful expected-status requests covering home/blog/photos/Lab/about/both experiments/admin entry, current JS/CSS, current article, map/scene and a real local media file. `/api/session` returned unauthenticated Express JSON; protected releases/publish/map GET endpoints returned 401. `/atom.xml` returned XML with 37 entries, author and canonical self link.

Independent public Chromium acceptance by the main agent passed at 1440px/390px: header/footer native RSS navigation, correct footer order/no description, one raw-HTML discovery declaration, 37 canonical Atom entries, icon motion, hover/focus names and 44px targets, reduced/offscreen/controlled-hidden pause, keyboard Enter and Back for both experimental routes, and no room artwork before entry. Screenshots were visually inspected. Controlled hidden-event testing is not an OS background-tab claim, and this is functional verification rather than a new worldwide performance measurement.

Private evidence is under `output/deploy/20261116-rss-home-icons-dirty/` (overlay manifests, preparation/build/content/activation/final-state/public-HTTP reports) and `output/deploy/20261116-rss-icons-public-main/` (`feed/`, `icons/`, browser results and PNGs). The preserved first failed build remains separately recorded from the passing rebuild.

## Guarded rollback

Private backup root: `/var/lib/cirno11-deploy/20261116-rss-home-icons-dirty/backup/`. It retains the original six existing source files and the original absence of the two new modules, original app dist, publish ledger, original/installed fingerprints, owner-map snapshot and API unit snapshot. The immutable previous release remains in place.

The syntax-checked rollback script refuses a pending/newer publish, a different current pointer, changed source/content/env or changed owner map. When guards match it stops only the API, restores the original source/dist/ledger and previous static pointer, restarts the API, and verifies loopback health:

```sh
ssh root@plusplus7.com 'python3 /var/lib/cirno11-deploy/20261116-rss-home-icons-dirty/transaction.py rollback'
```

Rollback was prepared and syntax-checked, not executed. It preserves new/failed artifacts rather than deleting retained releases. The script SHA256 is the same `aab86d4443374f7a5e80ef19bbc290fc5fe8a083fd572a3cc65ad3cc92fddd42` as activation. Unrelated dirty workspace edits were not deployed.
