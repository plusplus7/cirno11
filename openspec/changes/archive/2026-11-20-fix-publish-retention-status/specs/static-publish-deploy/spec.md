# Spec Delta

## MODIFIED Requirements

### Requirement: Admin publishing status
The system SHALL expose publish status to the admin UI. A verified activated release SHALL be durably reported as succeeded before non-critical retention cleanup. Cleanup failures SHALL be reported as warnings without changing that successful result. A second publish SHALL NOT start until the previous operation, including housekeeping, has finished.

#### Scenario: Owner checks publish result
- **WHEN** the owner triggers or reviews a publish operation
- **THEN** the system reports whether the build is pending, succeeded, or failed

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

## ADDED Requirements

### Requirement: Guarded operator publishing repair
A privileged publishing repair SHALL check for pending publication and unexpected source/state/path changes before mutation, back up affected state, constrain ownership repair to validated static-release trees, and offer guarded recovery. It SHALL preserve current public output, content, media, private configuration, caches and unrelated services. Execution SHALL be left to the owner when the owner elects to run sudo.

#### Scenario: Repair bundle is delivered
- **WHEN** the owner elects to execute privileged repair themselves
- **THEN** the agent delivers a reviewable checked script and exact execution command without running its production-changing actions

#### Scenario: Production changed or an unsafe path is encountered
- **WHEN** a publish is pending, protected state drifted or a target escapes the intended regular-file release tree
- **THEN** repair refuses to mutate production and reports the guard failure
