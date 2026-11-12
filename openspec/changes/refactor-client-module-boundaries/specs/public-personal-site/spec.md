# Spec Delta

## ADDED Requirements

### Requirement: Frozen current-version frontend baseline
Frontend refactor acceptance SHALL compare the candidate with the current pre-refactor production build using identical frozen content, media, toolchain, compilation targets, minification and controlled measurement conditions. Reviewed dependency-sharing rules MAY differ to remove duplicated async code; the baseline MUST remain unchanged. Historical reports SHALL NOT substitute baselines.

#### Scenario: Baseline is prepared
- **WHEN** implementation is about to change frontend structure or formatting
- **THEN** the baseline source revision and dirty patch if any, dependency lock, runtime, browser, content and media identities, build inventory and measurement code are recorded and preserved
- **AND** baseline and candidate use identical inputs, compression, caching, viewport, network and CPU profiles

#### Scenario: Refactoring reveals duplicated asynchronous dependencies
- **WHEN** emitted graph inspection proves a pure dependency is duplicated across existing asynchronous features
- **THEN** the candidate may share that dependency through a documented async cache group while preserving route-gated loading
- **AND** the unchanged baseline, every relative size/transfer/timing gate and existing absolute budgets still apply without an allowance for additional chunks

#### Scenario: Comparison cannot be reproduced
- **WHEN** required content, media, dependencies or comparable measurements are missing or change during comparison
- **THEN** performance acceptance remains incomplete and no historical or different-content result is substituted as proof

### Requirement: Frontend bundle size non-regression
For equivalent content and build settings, the candidate SHALL NOT exceed the baseline's raw or gzip JavaScript and CSS bytes, checked separately for each entry's initial dependency set and for the union of all reachable asynchronous assets. All existing absolute release budgets SHALL also pass.

#### Scenario: Code or styles move between chunks
- **WHEN** a refactor changes chunk names, boundaries or shared dependencies
- **THEN** comparisons follow actual emitted dependencies, count each asset once within a set and include vendor/shared files
- **AND** a smaller initial chunk does not compensate for an increased asynchronous asset union, nor does a smaller route compensate for another route's increase

#### Scenario: Size regresses within an absolute budget
- **WHEN** any required raw or gzip JS or CSS comparison exceeds the baseline despite passing the existing absolute budget
- **THEN** the candidate fails size acceptance

### Requirement: Frontend loading time non-regression
Under matched controlled conditions, candidate median cold and warm loading times SHALL NOT exceed baseline medians for the defined frontend scenarios. Existing absolute timing and CLS gates SHALL remain in force for their originally applicable scenarios (home and carriage); article CLS remains a relative non-regression check, not a newly introduced absolute budget. Repeatable tail latency or CLS deterioration SHALL block acceptance even when medians pass.

#### Scenario: Required loading scenarios are measured
- **WHEN** final refactor acceptance runs
- **THEN** at least five samples per baseline and candidate scenario cover home LCP, archive readiness, covered-article readability/handoff, photography and Lab control readiness, and owner login/editor/photography readiness on desktop and mobile
- **AND** each scenario includes cold entry and same-context warm reload after frontend readiness and the frontend quiet boundary
- **AND** the same markers and workload define readiness on both builds

#### Scenario: Timing increases or appears noisy
- **WHEN** a median increases or a tail/CLS deterioration is observed
- **THEN** a predeclared matched repeat procedure preserves all attempts and checks reproducibility before acceptance
- **AND** a confirmed regression or unresolved comparison prevents acceptance; no percentage slowdown allowance, relaxed gate or selected fastest rerun is used

### Requirement: Frontend transfer and dependency isolation non-regression
For identical content and actions, candidate cold and warm complete frontend dependency response-body bytes SHALL NOT exceed baseline at the frontend quiet boundary. Background original-media completion SHALL NOT be required. Owner-code isolation, intent-gated experiments, responsive images and deferred decorative loading SHALL remain intact.

#### Scenario: Readiness timestamps capture different partial transfers
- **WHEN** baseline and candidate reach readiness with different fractions of HTML, JavaScript, CSS, JSON/API or font responses received
- **THEN** criticalBytes remains diagnostic only; strict transfer comparison uses complete response bodies at the frontend quiet boundary
- **AND** partial received progress is not reported as package growth or savings

#### Scenario: A visitor opens an ordinary page
- **WHEN** home, archive, article, photography, Lab, about or guestbook loads without experimental entry intent
- **THEN** owner workspace implementation and unrelated experiment code, data and artwork remain outside that page's requested dependency set
- **AND** unchanged presentation does not introduce duplicate image/preload transfers or earlier original-photo loading

#### Scenario: Transfer budgets are compared
- **WHEN** matched cold and warm scenarios complete
- **THEN** actual compressed frontend response bodies, cache reuse and failed frontend requests are recorded at equivalent boundaries
- **AND** complete frontend transfer and emitted raw/gzip size gates each pass independently; partial bytes received at readiness cannot compensate for either gate

### Requirement: Complete-content performance acceptance
Performance acceptance SHALL require unchanged public content and successful expected rendering, image decoding and interaction readiness. Missing content, hidden layout regressions, dropped features or blocked required resources MUST NOT count as performance improvements.

#### Scenario: A candidate appears faster because content is absent
- **WHEN** expected article bodies, images, map pins, visible scene objects or usable controls are missing, fail decoding, or are displaced by a layout regression
- **THEN** the affected performance sample and candidate fail acceptance regardless of reported speed or size

#### Scenario: Results are delivered
- **WHEN** refactor completion is reported
- **THEN** the report includes per-scenario baseline/candidate sizes, transfer totals, individual timings, medians, tails, CLS, content checks and every failed or incomplete attempt
- **AND** public-network observations remain separate from controlled causal comparisons and no production activation is implied

### Requirement: Concurrent local publication log persistence
The publication service SHALL serialize state persistence when concurrent build-output callbacks occur, retaining atomic state-file replacement and the existing success/failure/rollback contract.

#### Scenario: Concurrent build output
- **WHEN** one publication build emits multiple log callbacks concurrently
- **THEN** persistence completes without temporary-file rename collisions and the terminal persisted state identifies the verified release


### Requirement: Frontend-focused loading collection
Loading acceptance SHALL measure frontend UI startup and JavaScript/CSS size, without waiting for offscreen original media. Home LCP and article first-screen images SHALL decode; other image completeness SHALL retain separate functional evidence.

#### Scenario: An article has large original photography
- **WHEN** the article body and controls are ready while original photos continue downloading
- **THEN** readiness timestamps are recorded under the matched controlled profile
- **AND** collection waits for frontend dependencies to finish and become quiet, without waiting for background original-media completion
- **AND** media observed bytes are reported separately and are not used to claim frontend bundle savings


#### Scenario: Representative frontend entry points
- **WHEN** frontend loading acceptance runs
- **THEN** home, archive, one covered article, photography, Lab, owner login, editor and photography cover the changed frontend module families with paired desktop/mobile cold/warm samples
- **AND** unchanged experiments and duplicate article instances use retained functional/isolation evidence instead of repeated media loading benchmarks
