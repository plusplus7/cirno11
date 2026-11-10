## MODIFIED Requirements

### Requirement: Photography CRUD
The system SHALL allow the owner to create, read, update, and delete photography entries and associated image files. Photo upload SHALL accept multipart file uploads, preserve the original image file, and generate a separate compressed thumbnail with both media references recorded in saved photo metadata.

#### Scenario: Owner uploads photo
- **WHEN** the owner creates a photography entry with an image file, shooting date, and location
- **THEN** the system accepts the image as a multipart file upload, stores the original image file, generates a separate compressed thumbnail file, and records the metadata

#### Scenario: Owner updates photo metadata
- **WHEN** the owner edits a photography entry
- **THEN** the system updates the stored metadata

#### Scenario: Owner deletes photo entry
- **WHEN** the owner deletes a photography entry
- **THEN** the system removes or disables the metadata entry from the public gallery

#### Scenario: Owner uploads a large photo
- **WHEN** the owner uploads a photo larger than 20MB within the configured upload size limit
- **THEN** the system accepts the multipart upload without failing because of base64 JSON body expansion

### Requirement: Photo and lab management presentation
The admin UI SHALL make photo upload, photo metadata management, and lab metadata management easier to distinguish from the blog editor. Photo and lab metadata SHALL be manageable through structured list controls for routine add and delete operations instead of requiring raw JSON editing. The profile-content JSON editor SHALL provide parsing validation, formatting controls, and a save action; these controls SHALL NOT replace structured photo or lab management.

#### Scenario: Owner manages photos
- **WHEN** the owner views the photo manager
- **THEN** the system displays upload fields, upload action, and a structured photo list with thumbnails, titles, and delete controls

#### Scenario: Owner deletes photo metadata
- **WHEN** the owner deletes a photo from the structured photo list
- **THEN** the system removes the photo entry from stored photo metadata

#### Scenario: Owner manages lab metadata
- **WHEN** the owner views lab management
- **THEN** the system displays a structured lab item list with item details, delete controls, and enough context to distinguish it from photo metadata editing

#### Scenario: Owner adds lab metadata
- **WHEN** the owner submits the lab item form with valid fields for an external or internal tool
- **THEN** the system adds a valid lab metadata item to the structured lab list and persists it

#### Scenario: Owner edits valid JSON metadata
- **WHEN** the owner edits profile content in its JSON editor and the JSON is valid
- **THEN** the system allows the owner to format and save the metadata

#### Scenario: Owner edits invalid JSON metadata
- **WHEN** the owner edits profile content in its JSON editor and the JSON is invalid
- **THEN** the system displays validation feedback and prevents saving the malformed metadata
