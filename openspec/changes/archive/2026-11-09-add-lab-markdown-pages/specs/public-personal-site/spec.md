## MODIFIED Requirements

### Requirement: Public lab gallery
The system SHALL provide a public lab page showing configured tools as image, name, and description panels.

#### Scenario: Visitor opens lab page
- **WHEN** a visitor opens the lab page
- **THEN** the system displays each enabled lab item with its image, name, and description

### Requirement: Lab panel navigation
The system SHALL support lab panels that either navigate to an external URL, navigate to an internal application route, or open a Markdown-backed lab detail page.

#### Scenario: Visitor opens an external tool
- **WHEN** a visitor activates a lab panel configured with an external URL
- **THEN** the system navigates to the configured external URL

#### Scenario: Visitor opens an internal tool
- **WHEN** a visitor activates a lab panel configured with an internal route
- **THEN** the system navigates to the configured internal route

#### Scenario: Visitor opens a Markdown lab page
- **WHEN** a visitor activates a lab panel configured as a Markdown page
- **THEN** the system opens the generated `/lab/:id` page for that lab item

### Requirement: Polished photography and lab sections
The public photography and lab pages SHALL look intentional whether they contain entries or are currently empty.

#### Scenario: Visitor opens photography page with entries
- **WHEN** a visitor opens `/photos` and generated photo entries exist
- **THEN** the system displays date-grouped photography with image, title, date, and location hierarchy

#### Scenario: Visitor opens photography page without entries
- **WHEN** a visitor opens `/photos` and no generated photo entries exist
- **THEN** the system displays a polished empty state that preserves the section identity

#### Scenario: Visitor opens lab page with entries
- **WHEN** a visitor opens `/lab` and enabled lab tools exist
- **THEN** the system displays lab entries with image, destination type, name, description, and clear navigation affordance

#### Scenario: Visitor opens lab page without entries
- **WHEN** a visitor opens `/lab` and no enabled lab tools exist
- **THEN** the system displays a polished empty state that preserves the section identity

## ADDED Requirements

### Requirement: Public lab Markdown detail
The system SHALL provide a public detail page for each enabled Markdown lab item using rendered Markdown content.

#### Scenario: Visitor opens an enabled Markdown lab page
- **WHEN** a visitor opens `/lab/:id` for an enabled Markdown lab item
- **THEN** the system displays the lab item title, description, image, and rendered Markdown body

#### Scenario: Visitor opens a missing or disabled Markdown lab page
- **WHEN** a visitor opens `/lab/:id` for a missing, disabled, or non-page lab item
- **THEN** the system does not expose page body content and displays a deliberate not-found state
