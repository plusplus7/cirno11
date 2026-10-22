# Design

Use `public/lab/mysterious_space/` so Rsbuild includes the standalone documents in each static release. Vendor the original Three.js, font, and images locally. A fixed same-origin base makes URLs work with or without a directory redirect. Game keyboard handlers receive the event explicitly for browser compatibility.

Bypass React link interception for this directory, including links from the home Lab selection. A dry-run-first content-store migration changes only the matching legacy Lab URL into an internal route, preserving metadata and other entries. Applying requires an exclusive backup file; repeated application is harmless.

Deploy through a verified immutable release; synchronize the same source into production app/public for later publishing. No nginx or API changes are expected. Production actions await the explicit SSH/deploy confirmation required in resources/SRE_AGENT.md.
