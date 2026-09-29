## ADDED Requirements

### Requirement: Complete post metadata editing
The admin post editor SHALL allow the owner to edit summary and cover metadata in addition to title, slug, date, tags, publication state, and Markdown body.

#### Scenario: Owner edits discovery metadata
- **WHEN** the owner saves a valid summary or cover reference
- **THEN** the stored post and next public build contain the updated values

### Requirement: Structured content validation feedback
The admin API and UI SHALL validate managed content with shared runtime rules and SHALL identify invalid fields without falsely reporting a save.

#### Scenario: Owner enters an invalid post date or slug
- **WHEN** the owner attempts to save the post
- **THEN** the system rejects the save, preserves the editor values, and identifies the invalid field

#### Scenario: Owner creates a duplicate post identity
- **WHEN** the requested slug conflicts with another stored post
- **THEN** the system rejects the save without overwriting either post

### Requirement: Safe post identity update
The admin editor SHALL preserve the original identity of a loaded post and SHALL use an update operation when its slug or date changes.

#### Scenario: Owner renames a post
- **WHEN** the owner successfully changes the slug or date of an existing post
- **THEN** the store contains the new post identity and no stale old-path copy remains

### Requirement: Unsaved edit protection
The admin workspace SHALL warn the owner before discarding a draft that differs from the last loaded or saved value.

#### Scenario: Owner navigates away with unsaved changes
- **WHEN** the owner changes tabs, loads another post, logs out, or leaves the page
- **THEN** the system requires confirmation before discarding those changes

### Requirement: Actionable operation failures
The admin workspace SHALL display visible, operation-specific errors for content loading, saving, deletion, authentication, publication, and rollback failures.

#### Scenario: Content save fails
- **WHEN** the store rejects or cannot complete a save
- **THEN** the UI retains the unsaved values and displays the server-provided actionable error

### Requirement: Publish progress and release management
The admin workspace SHALL poll pending publication, display bounded build logs and recent verified releases, and allow rollback to an eligible release.

#### Scenario: Pending publish finishes
- **WHEN** a publish started by the owner succeeds or fails
- **THEN** the UI updates to the terminal status without requiring a page reload

#### Scenario: Owner selects rollback
- **WHEN** the owner confirms rollback to an eligible verified release
- **THEN** the UI reports the rollback result and identifies the newly active release
