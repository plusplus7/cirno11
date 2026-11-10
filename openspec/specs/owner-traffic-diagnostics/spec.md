# owner-traffic-diagnostics Specification

## Purpose
为博客站主提供基于主站访问日志的私有流量诊断，在资源有限的 VPS 上以有界离线统计查看来源 IP、请求路径及错误情况，同时明确采集范围、统计新鲜度和局限，避免影响公开博客与内容管理。

## Requirements

### Requirement: Owner-selected operational acceptance
Operational acceptance SHALL retain configured resource limits and verify one actual bounded run on the VPS before enabling the schedule. The owner's explicit waiver of OOM and timeout fault injection SHALL remove those injection tests and a dedicated test VM as release prerequisites. Unperformed injection tests MUST be recorded as waived, never as passed.

#### Scenario: Owner waives fault injection
- **WHEN** the owner explicitly chooses not to test OOM or timeout injection
- **THEN** the operator proceeds with actual guarded single-run checks and API/access regressions without requiring a dedicated fault-test VM
- **AND** memory, CPU, execution-time, input, output and disk limits remain enforced

### Requirement: Blog-specific collection boundary
The system SHALL collect diagnostic requests from the blog HTTPS ingress separately from other virtual hosts, HTTP redirects and unrelated proxy listeners. Records MUST include client address, timestamp, method, path, status, response bytes, user agent and request duration. Historical mixed logs MUST NOT be presented as blog-only traffic.

#### Scenario: Requests reach different ingress listeners
- **WHEN** the blog HTTPS ingress and an unrelated listener each receive requests
- **THEN** only the blog HTTPS request enters the blog diagnostic dataset

#### Scenario: Diagnostic collection starts
- **WHEN** dedicated collection is enabled after a period of mixed logging
- **THEN** the report states the dedicated collection start and does not backfill the mixed records

### Requirement: Client address provenance
The system SHALL use the connection client address unless an explicitly trusted proxy supplies a validated original address. Arbitrary client-supplied forwarding headers MUST NOT override the recorded client address.

#### Scenario: Direct client spoofs a forwarding header
- **WHEN** an untrusted direct client sends an X-Forwarded-For header
- **THEN** its header does not replace the connection address in the IP statistics

### Requirement: Scheduled bounded analysis
The system SHALL refresh a snapshot hourly for the current and previous six calendar days in Asia/Shanghai, with no permanently running analyzer. Reading diagnostics MUST NOT trigger analysis. Runs MUST exclude overlap and enforce configured memory, execution time, input and output size limits.

#### Scenario: Owner repeatedly opens diagnostics
- **WHEN** the owner reloads the diagnostics page between scheduled runs
- **THEN** the system serves the existing snapshot without starting additional analysis

#### Scenario: Run overlaps or exceeds its budget
- **WHEN** a run is already active or a new run reaches a configured resource limit
- **THEN** overlapping work is skipped or the bounded run stops, and public serving and content publishing remain available

### Requirement: Aggregate memory and swap budget
The analyzer and all descendants MUST share a memory-and-swap budget of at most 128 MiB. On cgroup v1 the adopted compatibility policy SHALL enforce both memory and memory+swap limits at or below 128 MiB with hierarchical accounting. On cgroup v2 memory at or below 128 MiB with zero swap SHALL satisfy this budget. Unverifiable accounting MUST prevent analysis; the system MUST NOT alter global swap or host cgroup mode.

#### Scenario: Owner selects compatibility on the existing VPS
- **WHEN** the explicit memory-swap-combined policy runs on cgroup v1 with supported controllers
- **THEN** the guard verifies hierarchical RAM+swap accounting and a combined limit no greater than 134217728 bytes before analysis
- **AND** reports identify the policy and combined peak without claiming swap is disabled

#### Scenario: Strict policy is used on legacy cgroups
- **WHEN** strict-no-swap is selected on cgroup v1
- **THEN** the guard refuses analysis rather than silently switching policy

#### Scenario: Required accounting or limits cannot be verified
- **WHEN** memory+swap controls, hierarchical descendant accounting, peak/OOM counters or the CPU limit are missing or invalid
- **THEN** the task fails closed and the last successful report is preserved

#### Scenario: Platform capability is checked before installation
- **WHEN** the root operator preflights the host
- **THEN** it distinguishes controller capability from actual diagnostic service limit validation and does not require the login session itself to be capped

### Requirement: Rotation-safe window accounting
The system SHALL include available current and rotated dedicated logs without counting a record twice because of rotation. A successful snapshot MUST describe its effective time window, timezone, input coverage and rejected-record count. Missing, unreadable or corrupt expected inputs MUST NOT silently yield a complete successful report.

#### Scenario: Log rotation occurs during analysis
- **WHEN** the active log rotates while a scheduled run reads its input
- **THEN** the run either publishes a consistently identified input snapshot without rotation-induced duplicates or fails while retaining the previous report

#### Scenario: Data does not cover seven full days
- **WHEN** dedicated collection began less than seven days ago
- **THEN** the report displays the actual collection start and shorter coverage

### Requirement: Owner diagnostic presentation
The authenticated admin workspace SHALL offer a 访问诊断 tab showing request totals, approximate unique visitors, recorded response bytes, daily trends, IP ranking, requested paths, HTTP status distribution and error-path rankings. IP rows SHALL include the full recorded IPv4 or IPv6 address, hits and recorded bytes. Request-duration metrics SHALL identify their units.

#### Scenario: Owner inspects IP rankings
- **WHEN** the owner opens a valid report
- **THEN** the page shows IPs ordered by request count and distinguishes request totals from approximate visitors

#### Scenario: Rankings are capped
- **WHEN** a panel contains more entries than the configured display limit
- **THEN** the page states the ranking limit and does not describe the displayed subset as all visiting IPs or all paths

### Requirement: Honest diagnostic interpretation
The UI SHALL display generation time, data-through time, timezone, sampling window and collection exclusions. It MUST explain that IPs are not people, bots and owner/test traffic can be included, browser cache and client navigation affect counts, and unlogged media bytes are absent from bandwidth totals. It MUST NOT claim geolocation or per-IP browsing history that the dataset does not provide.

#### Scenario: Owner reads traffic totals
- **WHEN** the owner views the diagnostic overview
- **THEN** bytes are labeled as recorded response bytes and the media exclusion and request-based counting limits are visible

### Requirement: Private snapshot access
All diagnostic data and status endpoints SHALL require a valid existing owner session and return private no-store responses. Snapshots MUST remain outside public build and media roots. Untrusted log-derived strings MUST be rendered as text; query strings and credentials MUST NOT appear in diagnostic output or job errors.

#### Scenario: Anonymous or expired session requests a snapshot
- **WHEN** a request without a valid owner session accesses any diagnostic endpoint
- **THEN** access is rejected without revealing IPs, paths, traffic totals or generation state

#### Scenario: Malicious or credential-bearing request enters a log
- **WHEN** a URL or user agent contains script markup or a credential-bearing query
- **THEN** the report does not execute the markup or expose the query or credential

### Requirement: Atomic reporting and visible failure
The system SHALL publish only validated complete snapshots atomically, retain the last successful snapshot on failure, and show missing, empty, stale and failed states distinctly. A snapshot SHALL become stale after two hours without a successful refresh. Failures MUST include a safe reason and the last attempt time without replacing the prior successful data with zeroes.

#### Scenario: First report is not available
- **WHEN** the owner opens diagnostics before the first successful run
- **THEN** the page shows that no report exists rather than showing zero visits

#### Scenario: Analysis fails after a previous success
- **WHEN** a run fails or is killed by its resource limit
- **THEN** the last successful snapshot remains readable with its original timestamp and stale/failed indicators as applicable

#### Scenario: Successful run has no matching requests
- **WHEN** a complete valid run finds no requests in the selected window
- **THEN** the report explicitly shows a successful empty dataset

### Requirement: Bounded private storage and reversible operation
The system SHALL rotate and compress dedicated logs with documented retention, enforce a bounded private report workspace and skip generation below a configured free-space floor. Disabling diagnostics MUST leave public routes, content, media and existing owner operations intact. Rollback MUST preserve original logs and restore only diagnostic-specific configuration changes.

#### Scenario: Available disk is below the configured floor
- **WHEN** a scheduled run observes insufficient free disk space
- **THEN** it skips analysis, preserves the last successful report and exposes a disk-space reason to the owner

#### Scenario: Operator disables diagnostics
- **WHEN** the operator stops the diagnostic schedule and restores the reviewed logging change
- **THEN** the blog remains available and the admin displays diagnostics as unavailable without changing content or release pointers
