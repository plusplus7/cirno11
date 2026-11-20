## ADDED Requirements

### Requirement: Independent content editor loading
The admin SHALL load the photography, Lab and friend-link collections independently and open each editor after its own successful read.

#### Scenario: Another admin request fails
- **WHEN** another admin endpoint fails but the collection request succeeds
- **THEN** the editor displays the loaded records and can edit the collection

#### Scenario: Collection read is pending or fails
- **WHEN** a collection is still loading or its own request fails
- **THEN** its edit controls are unavailable
- **AND** a failed read shows a retry action for that collection

### Requirement: Lab catalog version protection
The admin API SHALL require saves to match the version of the Lab catalog read by the editor.

#### Scenario: Save uses the current catalog version
- **WHEN** the owner submits a valid catalog with the token from `Lab-Revision` in `If-Match`
- **THEN** a successful save returns the saved catalog and its current token in `Lab-Revision`
- **AND** response compression preserves the catalog token

#### Scenario: Save uses a missing or stale catalog version
- **WHEN** the save omits the version or its valid version is stale
- **THEN** the API rejects the save with 428 for a missing version or 412 for a stale version, and preserves the saved catalog
- **AND** the editor receiving a 412 offers to reload the catalog and keeps the fields of an unsaved new entry

#### Scenario: New Lab entry uses an existing identity
- **WHEN** the owner tries to add an entry whose generated ID already exists
- **THEN** the editor retains the draft, reports the collision and leaves the existing entry intact
