# guestbook Specification

## Purpose
提供低门槛的全站访客留言与文章关联讨论，使匿名访客能够安全地交流并立即看到提交结果，同时让站主能够治理滥用，且留言服务故障不阻断现有静态博客阅读。

## Requirements

### Requirement: Unified guestbook entry
The system SHALL provide a navigable standalone `/guestbook` page containing ordinary and article-associated discussions, with anonymous nickname-and-text submission and no registration requirement.

#### Scenario: Visitor submits an ordinary message
- **WHEN** a visitor submits a valid verified message from the global guestbook without article context
- **THEN** it appears immediately in the global list and is excluded from every article-specific list

#### Scenario: Direct entry and empty state
- **WHEN** a visitor directly opens `/guestbook` with no discussions
- **THEN** the page loads with public navigation, a deliberate empty state and an accessible submission form

### Requirement: Article discussion association
The system SHALL provide discussion entry and display below each published article, using one shared discussion record across global and article views. Only discussions associated with that article SHALL be displayed there. Source titles and links MUST be derived from currently published metadata.

#### Scenario: Submit below an article
- **WHEN** a visitor submits a valid verified message below published article A
- **THEN** the same discussion appears below A and in the global guestbook with a canonical source link to A, but not below B

#### Scenario: Forged or private article association
- **WHEN** a submission names a missing or unpublished article or supplies a custom source title or URL
- **THEN** it is rejected without revealing unpublished metadata or creating a discussion

#### Scenario: Article changes
- **WHEN** an article title changes under the same identity
- **THEN** its discussion source uses the current title without duplicating messages

#### Scenario: Source becomes unavailable
- **WHEN** a linked article is withdrawn or its identity is removed
- **THEN** existing discussions remain globally readable with an unavailable-source label, no withdrawn title or link, and no new replies until the article identity is published again

#### Scenario: Active publication cannot be verified
- **WHEN** the activated release changes and its published article directory cannot be validated
- **THEN** global discussions expose no source titles or links from the previous release, article-filtered reads return a retryable unavailable result, and article-associated writes stop until the active directory is valid

### Requirement: Flat replies with inherited context
The system SHALL support replies to specific messages using a flat chronological reply list within one discussion. Reply context MUST inherit the discussion's source, and the server MUST reject cross-discussion reply targets or altered source context.

#### Scenario: Global reply to an article discussion
- **WHEN** a visitor replies from the global guestbook to a message associated with article A
- **THEN** the reply appears in the same discussion in both global and A views, indicating its reply target without another indentation level

#### Scenario: Cross-discussion forgery
- **WHEN** a reply references a message in another discussion or attempts to replace the inherited article
- **THEN** the server rejects it without inserting a reply

### Requirement: Bounded discussion browsing
The system SHALL paginate discussions and replies, order root discussions newest first without bumping on replies, and order replies oldest first with deterministic tie-breaking. Invalid or excessive pagination inputs MUST NOT cause unbounded reads.

#### Scenario: Long discussion
- **WHEN** a discussion has more replies than its preview limit
- **THEN** the visitor can expand and page through replies without loading the entire discussion initially

#### Scenario: Invalid cursor
- **WHEN** a request supplies an invalid cursor, a cursor for another article scope, or an excessive page size
- **THEN** the service rejects or safely bounds the request without exposing another scope or an unbounded result

### Requirement: Low-friction server-verified submission
The system SHALL use adaptive human verification for every new anonymous message and reply, validate tokens on the server against the expected site and action, and publish accepted messages immediately. Expired, replayed, invalid, unavailable or misconfigured verification MUST NOT permit new writes.

#### Scenario: Normal submission
- **WHEN** a visitor completes verification and all submission checks pass
- **THEN** the server commits the message and the interface displays it without an owner approval step

#### Scenario: Verification failure
- **WHEN** verification expires, is replayed, has the wrong site/action, fails or times out
- **THEN** no message is written, the interface preserves the draft and offers a bounded retry with fresh verification when required

#### Scenario: Missing production credentials
- **WHEN** production verification secrets or expected host configuration are absent
- **THEN** anonymous writes remain unavailable and no development bypass is used

### Requirement: Idempotent anonymous writes
The system SHALL accept an unguessable idempotency key for submissions and atomically prevent duplicate successful writes during the configured retry window. An identical successful retry SHALL return the existing result without requiring reuse of a consumed verification token; changed payloads with the same key MUST conflict.

#### Scenario: Lost response and retry
- **WHEN** a committed submission is retried with the same key and content after its response was lost
- **THEN** it resolves to the same message ID and does not create another message or reconsume the token

#### Scenario: Concurrent retries
- **WHEN** concurrent requests use the same key
- **THEN** at most one message is created and a conflicting payload is rejected

#### Scenario: Retried removed content
- **WHEN** a successful key is retried after its message is deleted or discussion hidden
- **THEN** the response does not reveal the removed content or republish it

### Requirement: Safe plain-text content
The system SHALL accept bounded Unicode nickname and body strings, support line breaks and emoji, and render all user-controlled content as inert text across public pages, reply references and owner interfaces. It MUST NOT interpret submitted content as HTML, Markdown, executable templates or clickable URLs.

#### Scenario: Stored XSS payload
- **WHEN** a nickname or message contains script tags, event-handler markup, encoded markup or a javascript URL
- **THEN** every display surface renders it as inert text without executing scripts, creating injected DOM elements or requesting attacker-specified resources

#### Scenario: Ordinary code discussion
- **WHEN** a valid-length message contains HTML examples, SQL keywords, quotes, line breaks and emoji
- **THEN** its text is preserved and displayed without relying on dangerous-keyword removal

#### Scenario: Malformed input
- **WHEN** a write supplies oversized data, invalid field types, disallowed control characters, unknown writable fields or forged owner/status metadata
- **THEN** the server rejects it before expensive processing or storage

### Requirement: Injection-resistant data operations
The system MUST keep submitted data separate from database query structure, filesystem paths, executable code and remote-resource fetching. Public clients MUST NOT choose internal identifiers, role, timestamp, moderation state or data-storage destinations.

#### Scenario: SQL injection string
- **WHEN** a valid-length body contains SQL syntax and quotes
- **THEN** it is stored as a value and cannot alter queries, access other records or modify schema

#### Scenario: Object or path injection
- **WHEN** a request contains nested query operators, prototype-related fields, path traversal values or command expressions
- **THEN** invalid structures are rejected and no command, path traversal or user-directed outbound fetch occurs

### Requirement: Bounded abuse handling
The system SHALL bound request bytes, submission frequency, verification concurrency, read pagination, successful global writes, storage growth and diagnostic retention. Trusted client-address derivation MUST resist forged forwarding headers. Limits MUST apply to replies and reports as well as root submissions.

#### Scenario: Automated flooding
- **WHEN** client or global request limits are exceeded
- **THEN** the service rejects early with a bounded response and retry guidance without issuing unbounded external verification calls

#### Scenario: Storage or database unavailable
- **WHEN** storage limits, low-disk protection, database contention or unavailable persistence prevent safe writes
- **THEN** no success is claimed, new writes stop safely and existing static article reading remains available

#### Scenario: Forwarding-header spoof
- **WHEN** a visitor changes a client-supplied forwarding header
- **THEN** they cannot select the trusted client address used for submission limits or bypass a source restriction

### Requirement: Owner moderation and identity
The system SHALL provide owner-authenticated management to reply with a verified owner marker, delete messages, hide or restore discussions, review reports, temporarily block a source and disable or enable anonymous submissions. Management mutations MUST enforce the existing owner-session, origin and CSRF protections. Nicknames MUST NOT establish visitor identity or editing rights.

#### Scenario: Spoofed owner
- **WHEN** an anonymous visitor uses the owner's nickname or sends a role field
- **THEN** the visitor cannot obtain a verified owner marker or owner privileges

#### Scenario: Unauthorized management
- **WHEN** a request lacks a valid owner session, required CSRF protection or valid private-service authorization
- **THEN** management is denied without disclosing private data or mutating discussions

#### Scenario: Delete and hide
- **WHEN** the owner deletes a message with replies
- **THEN** subsequent reads show an anonymous deleted placeholder while preserving reply structure
- **AND** hiding its discussion removes the whole discussion from all public list and reply endpoints

#### Scenario: Close submissions
- **WHEN** the owner disables anonymous submissions
- **THEN** new anonymous messages, replies and reports are rejected while existing public discussions remain readable

### Requirement: Bounded reporting and privacy
The system SHALL allow limited duplicate-resistant reports, expose them only to the owner and avoid automatically hiding content solely from report counts. Public APIs MUST NOT expose raw addresses, abuse identifiers, private metadata or credentials. Sensitive operational data SHALL have documented finite retention.

#### Scenario: Repeated reports
- **WHEN** a source repeatedly reports one message
- **THEN** stored reports and request costs remain bounded and the message is not automatically removed solely by volume

#### Scenario: Public data access
- **WHEN** a visitor requests a discussion or submits invalid data
- **THEN** the response and public logs do not disclose private paths, internal exceptions, verification secrets or private abuse records

### Requirement: Persistent isolated runtime
The guestbook SHALL operate under a separate low-privilege process on the existing server, with a private persistent datastore outside static and release directories, without blog-publishing credentials or content-write permissions. Public ingress MUST NOT expose private management endpoints. Platform resource controls MUST be verified on the actual target before production enablement.

#### Scenario: Secret-free production startup environment
- **WHEN** the guestbook or owner management bridge loads its production credentials
- **THEN** each reads only its approved private configuration file into ordinary configuration objects, secrets are not assigned to process environments or inherited by child processes, and unsafe or missing configuration fails closed without printing its contents

#### Scenario: Crash metadata validation
- **WHEN** isolated synthetic parent and child processes exercise the target crash collector under the production policy
- **THEN** secret markers do not appear in crash environment metadata and no persistent core is retained; historical root-only incident records are separately contained and documented rather than represented as never having existed

#### Scenario: Guestbook compromise boundary
- **WHEN** the guestbook runtime accesses its configured environment and writable paths
- **THEN** blog publishing secrets and article modification privileges are unavailable, and only the dedicated persistent directory is writable as designed

#### Scenario: Application release or rollback
- **WHEN** static content or application code is published or rolled back
- **THEN** existing guestbook records are preserved and no stale datastore replaces them

### Requirement: Recoverable and non-blocking guestbook
The system SHALL provide consistent bounded backups, validated isolated restore and a guestbook-unavailable state that does not prevent static article reading. Guestbook code and verification MUST NOT be required for initial article content display. Moderation results MUST NOT remain exposed through reusable public API caches.

#### Scenario: Guestbook outage
- **WHEN** the guestbook process or verification dependency is unavailable
- **THEN** the article remains readable and the discussion form presents an actionable unavailable or retry state without clearing a draft

#### Scenario: Backup restore
- **WHEN** a consistent backup is restored into an isolated environment
- **THEN** committed discussions, replies, source associations and moderation states are intact and integrity checks pass

#### Scenario: Interrupted backup and rotation
- **WHEN** a backup process is terminated before its snapshot is completely validated and durably published
- **THEN** no incomplete file is treated as a completed snapshot, existing successful snapshots remain intact, and the next exclusive backup safely removes abandoned temporary files before retaining at most three completed snapshots

#### Scenario: Concurrent snapshot operations
- **WHEN** a backup or restore already holds the snapshot directory's kernel lock
- **THEN** a second backup or restore fails without altering completed snapshots or live data, and process termination releases the lock without manual removal

#### Scenario: Moderated content reload
- **WHEN** a visitor reloads a discussion after owner deletion or hiding
- **THEN** the result reflects the current moderation state rather than a stale public API cache

### Requirement: Owner-approved controlled activation preserves verification
The operator SHALL default to disabled anonymous writes until acceptance is complete. An owner may explicitly authorize a recorded controlled activation before device and fresh-token acceptance is complete; outstanding evidence SHALL remain incomplete and verification SHALL still fail closed.

#### Scenario: Owner explicitly accepts outstanding device acceptance
- **WHEN** the owner explicitly requests enabling anonymous publication with the existing configured secret after actual isolation, resource, backup and ingress checks pass
- **THEN** the operator may enable the submission setting, records the exception and immediate disable method, and leaves fresh-token, domestic/mobile/in-app-browser acceptance incomplete without bypassing verification
