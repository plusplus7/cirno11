## MODIFIED Requirements

### Requirement: Lab metadata storage
The system SHALL store lab panel metadata, descriptions, and Markdown page bodies in a structured JSON document in the GitHub content repository.

#### Scenario: Lab metadata is committed
- **WHEN** the owner creates or updates a lab entry
- **THEN** the system commits the updated lab metadata document to GitHub

#### Scenario: Markdown lab page body is committed
- **WHEN** the owner creates or updates a Markdown lab page
- **THEN** the system commits the page body together with its lab metadata

### Requirement: Content read model for builds
The system SHALL provide a build-readable content model derived from GitHub posts and metadata documents.

#### Scenario: Build loads content
- **WHEN** the public site build starts
- **THEN** the system reads posts, photography metadata, and lab metadata from the GitHub content repository

#### Scenario: Build renders Markdown lab page content
- **WHEN** the public site build includes an enabled Markdown lab page
- **THEN** the generated site data contains rendered HTML for the page body
