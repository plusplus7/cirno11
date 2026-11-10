# Serve Mysterious Space over the main site's HTTPS origin

The Lab game currently uses `http://plusplus7.com:8080/mysterious_space/`, which causes access problems. Copy the existing static game to `/lab/mysterious_space/`, including its dependencies, and update the existing Lab entry. Preserve both puzzles and their keyboard controls.

The site build must retain the game across future admin publishes. The old service remains available during migration.
