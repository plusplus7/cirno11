# article-reading-experience Specification

## Purpose
Help readers navigate, reference, and read long-form articles across screen sizes and input methods.

## Requirements

### Requirement: Stable article outline
The system SHALL generate a deterministic outline for each published article and SHALL render matching stable IDs on eligible headings.

#### Scenario: Article contains repeated bilingual headings
- **WHEN** a published article contains Chinese, Latin, punctuation-only, or repeated eligible headings
- **THEN** the generated outline and rendered body use non-empty unique IDs that remain identical across builds with unchanged content

#### Scenario: Visitor opens a heading link
- **WHEN** a visitor opens an article URL containing a generated heading fragment
- **THEN** the browser positions the matching heading below persistent navigation and the heading can receive visible focus

### Requirement: Article navigation and progress
The article page SHALL expose reading progress and outline navigation appropriate to the viewport without obscuring content.

#### Scenario: Visitor reads a long article
- **WHEN** the visitor scrolls through an article with eligible headings
- **THEN** the progress indicator updates and the outline identifies the current section

#### Scenario: Visitor uses a narrow viewport
- **WHEN** the article is displayed at mobile width
- **THEN** outline navigation is available through a compact disclosure and neither it nor the progress indicator causes horizontal overflow

#### Scenario: Visitor prefers reduced motion
- **WHEN** the visitor activates an outline link with reduced-motion preference enabled
- **THEN** the system navigates to the heading without forced smooth animation

### Requirement: Reading metadata and article context
The system SHALL display deterministic reading time and word count and SHALL provide chronological and related published-article context.

#### Scenario: Visitor opens an article
- **WHEN** a published article payload loads
- **THEN** the article displays its generated word count and rounded reading time with previous, next, or related links when such published entries exist

#### Scenario: No contextual article exists
- **WHEN** an article has no eligible previous, next, or related published entry
- **THEN** the page omits the unavailable control without an empty or broken link

### Requirement: Copyable article references
The article page SHALL let keyboard and pointer users copy code blocks and stable heading links with perceivable result feedback.

#### Scenario: Visitor copies a code block
- **WHEN** the visitor activates a code block copy control and clipboard access succeeds
- **THEN** the exact displayed code is copied and a non-color-only success state is announced

#### Scenario: Clipboard access fails
- **WHEN** a code or heading-link copy action cannot access the clipboard
- **THEN** the page keeps the content usable and reports a recoverable failure

### Requirement: Focused article images
The article page SHALL allow content images to be viewed in an accessible focused presentation without requiring navigation away from the article.

#### Scenario: Visitor focuses an article image
- **WHEN** the visitor activates an eligible content image
- **THEN** a dialog displays the larger image, exposes an accessible name and close control, contains keyboard focus, and locks background scrolling

#### Scenario: Visitor closes a focused image
- **WHEN** the visitor presses Escape or activates the close control
- **THEN** the dialog closes, background scrolling is restored, and focus returns to the image trigger

### Requirement: Contained technical content
The article layout MUST keep code blocks, preformatted content, tables, and media readable without widening the page viewport.

#### Scenario: Article contains wide technical content
- **WHEN** a code block or table is wider than the article column on a narrow viewport
- **THEN** that element provides contained horizontal scrolling while the document itself has no horizontal overflow
