# Local verification — 2026-10-22

- Retrieved the original landing page, game.html, game1.html, pass.html, top.jpg, crate.gif, Three.js r80 and its Helvetiker font from the existing public port-8080 service. No upstream game logic or library upgrade; added charset/base, moved dependencies to local vendor paths, and passed keyboard events explicitly.
- `npm run check`: passed.
- `npm test`: 13 files, 87 tests passed. The new standalone-navigation regression failed before the routing fix and passed afterward.
- `PUBLIC_BASE_URL=https://plusplus7.com npm run build:static`: passed. `verifyRelease('./dist')`: passed.
- Content migration dry run located the legacy entry. Applied to an isolated local content fixture, checked every unaffected field/entry, and ran a second time successfully without another write. No production content was changed.
- Browser at local static preview: no-slash path redirects to the directory; landing page starts the easy puzzle; both puzzles create a canvas, load texture/font, and request only same-origin game dependencies. The large puzzle's JavaScript, texture and font all return 200.
- W moves the easy puzzle camera (z 225 to 50), releasing W clears the pressed state. Programmatically placing the large-puzzle camera on its E tile triggers pass.html with a passtime query; this checks the completion transition, not manual maze solving.
- Browser warnings were the original Three.js legacy-material warning; preview favicon 404 is unrelated. No game resource failures observed.
- Tracked generated site-data.json was restored after build. No unrelated App/style/cover work was reverted or included in the game deployment scope.
- After explicit user confirmation, production deployed at `/var/www/cirno11/releases/20261022-mysterious-space-082146-dirty`, retaining rollback `/var/www/cirno11/releases/20261022-081658-dirty`. Persistent GitHub Lab metadata and production app sources were migrated. HTTPS resources, public manifest, main routes, API, media, and browser game startup/controls passed. Full production verification, existing backend test differences, commands, and rollback details: [deployment record](../../../../resources/DEPLOY_2026-10-22_MYSTERIOUS_SPACE.md).
