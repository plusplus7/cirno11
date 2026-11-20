## ADDED Requirements

### Requirement: Durable publish job record
The publish service SHALL persist job identity, state, timestamps, release association, and bounded log location atomically so status remains available after UI reload and API process restart.

#### Scenario: API restarts after a completed publish
- **WHEN** the owner requests publish status after restart
- **THEN** the API returns the persisted terminal job result and associated release

### Requirement: Release history
The system SHALL maintain a bounded history of verified immutable releases and identify the currently active release.

#### Scenario: Owner lists releases
- **WHEN** the owner requests release history
- **THEN** the API returns recent verified releases, creation times, and active status without exposing arbitrary filesystem paths

### Requirement: Owner rollback
The system SHALL allow the owner to atomically reactivate an eligible previously verified release without rebuilding content.

#### Scenario: Rollback succeeds
- **WHEN** the owner confirms an eligible target release
- **THEN** the active release pointer switches atomically and the rollback is recorded

#### Scenario: Rollback target is invalid
- **WHEN** the requested release is missing, unverified, or outside managed release history
- **THEN** the active release remains unchanged and the API rejects the request

### Requirement: Release retention
The publish service SHALL remove obsolete releases according to configured retention while preserving the active release, rollback safety, and any pending release.

#### Scenario: Retention runs after publication
- **WHEN** verified release count exceeds the configured limit
- **THEN** only eligible oldest releases are removed and the active release remains intact

## MODIFIED Requirements

### Requirement: Immutable release output
The system SHALL publish generated static files into immutable release directories and record a verified manifest for each successful release.

#### Scenario: Build succeeds
- **WHEN** a public build and extended verification complete successfully
- **THEN** the system writes a new immutable release with its verification and discovery metadata

### Requirement: Atomic release activation
The system SHALL activate a new or rolled-back public release only after extended functional, content-integrity and applicable performance verification succeeds. Production activation SHALL preserve recoverable previous application, static output, publish state and changed hosting configuration.

#### Scenario: Verified release is activated
- **WHEN** a new release passes shell, route, payload, asset, discovery artifact, and draft-exclusion checks
- **THEN** the system atomically switches the active release pointer and records the active identifier

#### Scenario: Build fails
- **WHEN** build or extended verification fails
- **THEN** the system keeps serving the previous active release and persists the failure and bounded diagnostic log

#### Scenario: Post-deploy safety or functionality fails
- **WHEN** production verification finds broken public/admin behavior, content loss or unsafe transport/cache configuration
- **THEN** SRE restores the affected prior application/static/configuration/state and rechecks public routes and API health
- **AND** production secrets, content, media and owner map are preserved

### Requirement: Admin publishing status
The system SHALL expose current and recent publish status, bounded logs, release history, and rollback results to authenticated owner clients.
A verified activated release SHALL be durably reported as succeeded before non-critical retention cleanup. Cleanup failures SHALL be reported as warnings without changing that successful result. A second publish SHALL NOT start until the previous operation, including housekeeping, has finished.

#### Scenario: Owner checks publish result
- **WHEN** the owner triggers, polls, or reviews a publish operation
- **THEN** the system reports pending, succeeded, or failed state with timestamps and safe diagnostic details

#### Scenario: Old release deletion fails after activation
- **WHEN** activation succeeds but an old release cannot be deleted
- **THEN** the active verified release and succeeded result remain persisted
- **AND** a warning identifies the failed cleanup and its record remains available for retry

#### Scenario: Cleanup partially succeeds
- **WHEN** some excess releases are removed but another removal fails
- **THEN** only successfully removed records disappear from release history
- **AND** current and protected releases are not removed

#### Scenario: Owner starts again while cleanup is pending
- **WHEN** the previous result is succeeded but its retention work has not completed
- **THEN** the system returns the existing operation without starting a concurrent build
