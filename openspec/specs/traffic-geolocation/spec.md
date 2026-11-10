# traffic-geolocation Specification

## Purpose
在博客私有访问诊断中提供可解释的IP归属地区、全站来源地区排行，以及每个热门请求路径的主要来源地区。统计从完整受限日志得到，保持小VPS资源边界、未知状态和现有报表的兼容性，帮助站主识别访问分布而不将IP归属地当作个人真实位置。

## Requirements

### Requirement: IP location enrichment
The owner report SHALL show a country, subdivision and city beside each displayed IPv4 or IPv6 address when the selected offline dataset supplies them. Missing fields and non-public or unmapped addresses MUST have explicit states without fabricated locations.

#### Scenario: Address resolves at different precision
- **WHEN** one displayed IP resolves to a city and another resolves only to a country
- **THEN** both retain their full IP and existing metrics while showing only their supported location fields and precision

#### Scenario: Reserved or unmatched address
- **WHEN** an address is non-public or the valid dataset has no matching range
- **THEN** it is labeled as non-locatable or unknown and is not assigned a guessed city

### Requirement: Per-path leading source regions
Each displayed popular path SHALL show up to three known source regions ranked by requests, their request counts and shares of all requests to that path. The report MUST separately expose that path's unlocated requests and indicate truncated rankings. Ties MUST be deterministic.

#### Scenario: A path has many regions and unknown traffic
- **WHEN** a path has requests from four known regions and unmapped addresses
- **THEN** its leading three regions are shown with shares using all of that path's requests, alongside unlocated counts and a truncation indication

### Requirement: Whole-report region ranking
The report SHALL provide a whole-report region ranking by request count with recorded bytes, shares of all matching requests and a display limit. It MUST expose located and unlocated totals and MUST NOT normalize a displayed subset to misleading 100 percent coverage.

#### Scenario: More regions than displayed
- **WHEN** matching traffic contains more regions than the configured panel limit
- **THEN** only the leading regions are displayed, while totals and shares still refer to all matching traffic

### Requirement: Complete joint accounting
Geographic counts SHALL use the same complete bounded input, collection start, time window and exclusion rules as the base report. Per-path regions MUST be calculated from each matching request's IP and path, not inferred from separately truncated panels. Adding geography MUST NOT change base request or byte totals.

#### Scenario: A leading path is dominated by IPs outside the IP panel
- **WHEN** addresses omitted from the displayed IP ranking generate most requests to a displayed path
- **THEN** those requests still contribute to that path's geographic ranking and the whole-report region totals

### Requirement: Offline and private processing
Location lookup SHALL run only during the existing bounded offline job. Opening or reloading the owner page MUST NOT trigger lookup or analysis, send visitor IPs to third parties, or expose the database, temporary inputs or snapshots through public routes. Existing session and private no-store requirements SHALL remain in force.

#### Scenario: Owner repeatedly opens the report
- **WHEN** the owner reloads diagnostics between scheduled jobs
- **THEN** only the existing private snapshot is read and no external geolocation requests are made

### Requirement: Honest location interpretation
The report SHALL identify the provider, immutable dataset version and build dates, and explain that locations describe approximate IP/network origins rather than people or precise addresses. Partial, unknown and unavailable geography MUST remain distinct. Region counts SHALL be identified as request counts rather than people.

#### Scenario: Dataset lacks a city or represents a proxy endpoint
- **WHEN** the owner views a partial location or a proxy/network address
- **THEN** the interface does not imply a precise or verified visitor residence

### Requirement: Compatible snapshot extension
Existing snapshots without geography SHALL remain readable. Older consumers SHALL continue to read the base report after enrichment is deployed or rolled back. A present geographic extension MUST be bounded, validated and associated with the same generation and totals; stale geography from another generation MUST NOT be attached.

#### Scenario: API and producer are updated separately
- **WHEN** the new API reads an old snapshot, or the old API reads an enriched snapshot
- **THEN** the base report remains available, and missing geography is not presented as zero geographic traffic

### Requirement: Explicit unavailable geography
If optional geographic data is absent or invalid at job startup, the system SHALL preserve base-report availability and explicitly mark geographic enrichment unavailable. Unknown-address counts MUST NOT be substituted for an unavailable database. Resource-limit violations or unexpected worker failures during enabled enrichment SHALL fail the bounded job and preserve its prior snapshot.

#### Scenario: Database is missing
- **WHEN** a valid base report is generated without its configured geographic database
- **THEN** the new snapshot identifies geographic data as unavailable and does not reuse old locations or report false zero region totals

#### Scenario: Enrichment exhausts its workspace
- **WHEN** enabled geographic aggregation reaches a configured resource or capacity limit
- **THEN** no partially enriched report is published and the previous successful snapshot is retained

### Requirement: Preserved resource envelope
The full job and all descendants SHALL retain the existing 128 MiB aggregate RAM-plus-swap limit, 25 percent single-core CPU quota, 120-second unit envelope, actual 20-second analysis phase, 32 MiB input/workspace bounds, 5 MiB output bound and 512 MiB free-space floor. Database storage and updates MUST have separate explicit bounds and preserve the free-space floor.

#### Scenario: Geography runs on the constrained VPS
- **WHEN** the enriched job runs normally or receives high-cardinality input
- **THEN** its real limits, aggregate peak and runtime are verified without raising budgets, adding service phases or publishing partial results

### Requirement: Verified dataset deployment
The lookup implementation and paired IPv4/IPv6 datasets SHALL have pinned provenance, licenses and checksums. Dataset activation MUST be atomic and reversible, must not mix versions within one report, and MUST preserve logs, collection start, content and existing reports. Deployment SHALL require a verified bounded run before resuming hourly scheduling.

#### Scenario: Dataset update fails or changes during a run
- **WHEN** a candidate dataset fails validation or the active version is switched while a report is being generated
- **THEN** the report either uses its captured valid version consistently or fails without corrupting the old dataset or report
