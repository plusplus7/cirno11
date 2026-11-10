# reading-radio Specification

## Purpose
Provide an experimental personal reading radio that assembles real public writing and photography into transparent, visitor-controlled journeys while retaining immediate access to the complete archive.

## Requirements

### Requirement: Deterministic published-content journeys
The system SHALL compose repeatable journeys by theme, whole-article reading budget and edition using only published identities, with faithful metadata and explicit selection reasons.

#### Scenario: Finite time is selected
- **WHEN** a visitor selects5 or15 minutes
- **THEN** at most4 whole articles fit the estimated text budget, photographs are counted separately and the journey has no duplicate items
- **AND** if no article fits, the shortest available article is shown with an explicit over-budget indication

#### Scenario: Content is sparse or historically tagged
- **WHEN** a channel is empty, photos are unpublished, or a technical article has a generic life tag
- **THEN** drafts are excluded, empty states remain usable and specific technical evidence takes precedence over a generic tag

### Requirement: Immediate and complete discovery
The system SHALL show a current content item and visible itinerary on entry, provide channel/time/edition controls and expose the full searchable public catalogue without a walking or hidden-object prerequisite.

#### Scenario: Visitor tunes and jumps
- **WHEN** a visitor changes channel/time or chooses a catalogue item
- **THEN** the current item and itinerary update coherently and every public item remains directly reachable

### Requirement: Reproducible visitor state
The system SHALL represent journey selection in a bounded URL and allow explicit browser-local pocket storage without any backend mutation.

#### Scenario: Share or revisit
- **WHEN** the visitor copies a journey, reloads, uses browser Back/Forward or revisits with removed/invalid item IDs
- **THEN** valid current selections restore deterministically, invalid state safely defaults and clipboard denial exposes a manually copyable URL

#### Scenario: Pocket storage is unavailable
- **WHEN** local storage is corrupt, contains stale identities or cannot be written
- **THEN** only current public IDs are used and the pocket still works for the current session with visible feedback

### Requirement: Faithful accessible content reading
The system SHALL open full published articles or photo originals only after intent, preserve original content and provide loading, error, retry, close and canonical exits.

#### Scenario: Full content is opened and retried
- **WHEN** a visitor opens content, encounters a failed article request and retries
- **THEN** the matching complete payload is rendered without fabricated text, stale requests cannot overwrite a new selection and Escape returns focus to the trigger

### Requirement: Isolated vintage experiment
The system SHALL provide `/lab/reading-radio` as a lazy, direct-loadable local experiment with carriage-inspired materials, keyboard/touch access, reduced-motion support and narrow-screen layout.

#### Scenario: Ordinary page or experimental page loads
- **WHEN** an ordinary homepage is opened
- **THEN** radio code/CSS, full articles and photo originals are not fetched and initial public JavaScript remains within270000raw bytes
- **WHEN** the radio opens at desktop or narrow dimensions
- **THEN** controls remain visible and keyboard operable, there is no horizontal overflow and canonical blog/carriage navigation works
