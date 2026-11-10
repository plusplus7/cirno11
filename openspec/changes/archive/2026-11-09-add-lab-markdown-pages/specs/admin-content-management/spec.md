## MODIFIED Requirements

### Requirement: Lab tool CRUD
The system SHALL allow the owner to create, read, update, and delete lab panel entries through structured admin controls.

#### Scenario: Owner creates external lab tool
- **WHEN** the owner creates a lab item with an image, name, description, and external URL
- **THEN** the system stores a lab entry that opens the external URL from the public lab page

#### Scenario: Owner creates internal lab tool
- **WHEN** the owner creates a lab item with an image, name, description, and internal route
- **THEN** the system stores a lab entry that opens the internal route from the public lab page

#### Scenario: Owner creates Markdown lab page
- **WHEN** the owner creates a lab item with an image, name, description, and Markdown body
- **THEN** the system stores a lab entry that opens a generated `/lab/:id` detail page from the public lab page

#### Scenario: Owner edits lab item metadata
- **WHEN** the owner edits an existing lab item and saves valid fields
- **THEN** the system persists the updated lab metadata without changing unrelated lab items

#### Scenario: Owner deletes lab tool
- **WHEN** the owner deletes a lab tool item from the admin list
- **THEN** the system removes the item from stored lab metadata

### Requirement: Photo and lab management presentation
The admin UI SHALL make photo upload, photo metadata management, and lab metadata management easier to distinguish from the blog editor. Photo and lab metadata SHALL be manageable through structured list controls for routine add, edit, and delete operations instead of requiring raw JSON editing. The profile-content JSON editor SHALL provide parsing validation, formatting controls, and a save action; these controls SHALL NOT replace structured photo or lab management.

#### Scenario: Owner manages photos
- **WHEN** the owner views the photo manager
- **THEN** the system displays upload fields, upload action, and a structured photo list with thumbnails, titles, and delete controls

#### Scenario: Owner deletes photo metadata
- **WHEN** the owner deletes a photo from the structured photo list
- **THEN** the system removes the photo entry from stored photo metadata

#### Scenario: Owner manages lab metadata
- **WHEN** the owner views lab management
- **THEN** the system displays a structured lab item list with item details, edit controls, delete controls, and enough context to distinguish it from photo metadata editing

#### Scenario: Owner adds lab metadata
- **WHEN** the owner submits the lab item form with valid fields for an external, internal, or Markdown page item
- **THEN** the system adds a valid lab metadata item to the structured lab list and persists it

#### Scenario: Owner previews Markdown lab page content
- **WHEN** the owner enters Markdown body content for a lab page item
- **THEN** the system displays a rendered preview without publishing the content

#### Scenario: Owner edits valid JSON metadata
- **WHEN** the owner edits profile content in its JSON editor and the JSON is valid
- **THEN** the system allows the owner to format and save the metadata

#### Scenario: Owner edits invalid JSON metadata
- **WHEN** the owner edits profile content in its JSON editor and the JSON is invalid
- **THEN** the system displays validation feedback and prevents saving the malformed metadata

#### Scenario: Owner edits lab metadata
- **WHEN** the owner selects an existing external, internal, or Markdown page item from the structured lab list and saves valid changes
- **THEN** the system updates that item without replacing unrelated lab entries
