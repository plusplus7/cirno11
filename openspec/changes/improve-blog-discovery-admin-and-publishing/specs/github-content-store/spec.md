## ADDED Requirements

### Requirement: Runtime content schema validation
The GitHub and local content stores MUST validate posts and managed JSON documents before accepting writes or returning them for a public build.

#### Scenario: Stored metadata is malformed
- **WHEN** a build reads metadata that violates the shared schema
- **THEN** the build fails with the document path and validation reason instead of silently publishing partial content

### Requirement: Unique post identity
The content store MUST prevent duplicate normalized public slugs and conflicting target paths.

#### Scenario: Two source files resolve to one slug
- **WHEN** the content store lists posts with duplicate normalized slugs
- **THEN** it reports a content integrity failure and the public build does not proceed

### Requirement: Conflict-aware GitHub writes
The GitHub content store SHALL translate stale-SHA or concurrent update failures into a content conflict result that does not claim the owner's edit was saved.

#### Scenario: GitHub content changes during editing
- **WHEN** the owner saves against a stale source revision
- **THEN** the system preserves the newer repository content and returns a conflict the UI can display

### Requirement: Safe post path move
The content store SHALL support moving an existing post to a new validated date/slug path while preventing silent data loss.

#### Scenario: Post path move succeeds
- **WHEN** the owner updates a post identity and the target is available
- **THEN** the new document is written and verified before the old document is removed

#### Scenario: Post path cleanup fails
- **WHEN** the new document is written but the old document cannot be removed
- **THEN** the operation reports an incomplete move and subsequent publication is blocked by duplicate identity validation
