# blog-feed-subscription Specification

## Purpose
Enable readers to discover and subscribe to published blog writing through a stable, standards-compliant public summary feed without requiring an account.

## Requirements

### Requirement: Canonical Atom summary feed
The system SHALL serve a UTF-8 Atom 1.0 feed at `/atom.xml` in each successful static release. The feed SHALL include site title, stable feed ID, valid update timestamp, author name, self link, and website link, using the configured public base URL for absolute links.

#### Scenario: Reader requests the subscription endpoint
- **WHEN** a reader requests `/atom.xml` from a built release
- **THEN** the response is parseable Atom XML rather than the application HTML shell, with the required feed metadata and links to the feed and website

#### Scenario: Archive contains no published articles
- **WHEN** a release is built with no published articles
- **THEN** the endpoint still contains valid feed metadata and a valid timestamp, with zero entries

### Requirement: Published article summaries and stable identities
The feed SHALL contain only published articles, ordered newest first. Each entry SHALL include title, stable ID based on its canonical article URL, an absolute article link, a valid update timestamp, and a plain-text summary using the article summary or excerpt fallback. Full article bodies SHALL be excluded.

#### Scenario: Published and draft content coexist
- **WHEN** the feed is generated from articles containing drafts and published entries
- **THEN** only published articles appear with their titles, dates, canonical links and summaries in descending article-date order
- **AND** draft metadata and bodies are absent

#### Scenario: Summary is absent or contains XML-sensitive text
- **WHEN** an article has no explicit summary or its text contains characters such as ampersands and angle brackets
- **THEN** its excerpt is used when needed and the parsed feed preserves the intended plain text without malformed XML or injected elements

#### Scenario: Release is rebuilt without changing article identities
- **WHEN** the same published articles are rebuilt
- **THEN** each article retains its existing entry ID so subscribers are not presented with new identities merely because of a rebuild

#### Scenario: Article is withdrawn
- **WHEN** an article is removed or unpublished and the next release is built
- **THEN** it is absent from that release's feed

### Requirement: Reader-visible subscription navigation
The ordinary public site header SHALL expose a keyboard-accessible native “RSS 订阅” link to `/atom.xml` immediately after “关于”. The footer SHALL place its native “RSS 订阅” link immediately after “ECS & Azure”, following the author credit, without a separate reader explanation. Both entries SHALL be usable on desktop and mobile without an admin API or subscription account.

#### Scenario: Visitor subscribes from the header
- **WHEN** a visitor opens an ordinary public page
- **THEN** the header shows “RSS 订阅” immediately after “关于”, opening `/atom.xml` through native document navigation
- **AND** the footer subscription entry remains available

#### Scenario: Visitor subscribes from an ordinary page
- **WHEN** a visitor opens the home page, blog archive, or published article
- **THEN** the footer provides the labeled subscription link after “ECS & Azure”, without a reader explanation
- **AND** activating the link uses native document navigation rather than SPA article routing

#### Scenario: Visitor uses keyboard or mobile
- **WHEN** the visitor navigates to the footer by keyboard or at a 390 CSS pixel viewport width
- **THEN** the link has visible focus, readable text, and a usable target without document-level horizontal overflow

### Requirement: Feed automatic discovery
Generated ordinary public route HTML SHALL contain exactly one Atom discovery link in its head, with `rel="alternate"`, `type="application/atom+xml"`, a descriptive title, and the absolute canonical feed URL. The declaration SHALL be available before JavaScript execution and remain correct after client-side navigation.

#### Scenario: Reader discovers subscriptions from a blog URL
- **WHEN** a reader inspects generated home, archive, or published article HTML without running JavaScript
- **THEN** it can discover the same canonical `/atom.xml` endpoint from the head declaration

#### Scenario: Visitor navigates between routes
- **WHEN** a visitor uses client-side navigation between ordinary public routes
- **THEN** there is still exactly one correct Atom discovery declaration
