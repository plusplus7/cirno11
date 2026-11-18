## ADDED Requirements
### Requirement: Owner-managed public track viewer
The site SHALL provide a read-only Caeloris viewer in Lab and authorize track mutations only through the owner session and mutation checks.

#### Scenario: Owner publishes a track
- **WHEN** the owner uploads a supported file and confirms its coordinate system
- **THEN** the visitor can browse the track, elevation profile and sky for the selected place and time

#### Scenario: Anonymous visitor
- **WHEN** a visitor browses Caeloris
- **THEN** the visitor has only read controls and the server rejects unauthenticated uploads and withdrawals

#### Scenario: Empty public collection
- **WHEN** no owner-uploaded tracks are available
- **THEN** the viewer shows an empty collection

### Requirement: Browse private local files
Visitors SHALL be able to open supported track files in their browser and view the route, elevation and sky without transmitting private file content or coordinates.

#### Scenario: Open a local track
- **WHEN** a visitor chooses a supported file and its source coordinate system
- **THEN** the viewer marks the track as local, renders it without online tiles, and discards it when the page reloads
