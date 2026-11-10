# github-content-store Specification

## Purpose
Define the GitHub-backed source of truth for published content and metadata, preserving accepted values and safe update behavior.

## Requirements

### Requirement: Markdown post storage
The system SHALL store blog posts as Markdown files with frontmatter in a GitHub content repository.

#### Scenario: Blog post is committed
- **WHEN** the owner creates or updates a blog post
- **THEN** the system commits a Markdown file containing frontmatter and body content to GitHub

### Requirement: Post frontmatter metadata
The system SHALL store blog post metadata in frontmatter fields required for routing, listing, filtering, draft state, and display.

#### Scenario: Post metadata is read
- **WHEN** the system reads a Markdown post from GitHub
- **THEN** the system can determine title, slug, date, tags, summary, cover when present, and published state from frontmatter

### Requirement: Photography metadata storage
The system SHALL store photography metadata in a structured JSON document in the GitHub content repository. Photography metadata SHALL be able to include both the original image URL and the generated thumbnail URL for each photo entry.

#### Scenario: Photo metadata is committed
- **WHEN** the owner creates or updates a photography entry
- **THEN** the system commits the updated photography metadata document to GitHub

#### Scenario: Photo metadata includes original and thumbnail references
- **WHEN** the owner uploads a new photography entry
- **THEN** the committed metadata contains a reference to the preserved original image and a reference to the generated thumbnail image

### Requirement: Lab metadata storage
The system SHALL store lab panel metadata, descriptions, and Markdown page bodies in a structured JSON document in the GitHub content repository.

#### Scenario: Lab metadata is committed
- **WHEN** the owner creates or updates a lab entry
- **THEN** the system commits the updated lab metadata document to GitHub

#### Scenario: Markdown lab page body is committed
- **WHEN** the owner creates or updates a Markdown lab page
- **THEN** the system commits the page body together with its lab metadata

### Requirement: GitHub write failures
The system MUST report GitHub write failures without falsely marking the operation as saved.

#### Scenario: GitHub commit fails
- **WHEN** GitHub rejects or fails a content write
- **THEN** the system returns a failure result and preserves the previous saved content state

### Requirement: Content read model for builds
The system SHALL provide a build-readable content model derived from GitHub posts and metadata documents.

#### Scenario: Build loads content
- **WHEN** the public site build starts
- **THEN** the system reads posts, photography metadata, and lab metadata from the GitHub content repository

#### Scenario: Build renders Markdown lab page content
- **WHEN** the public site build includes an enabled Markdown lab page
- **THEN** the generated site data contains rendered HTML for the page body

### Requirement: Local media references
The system SHALL allow GitHub metadata to reference image files stored outside GitHub, including preserved original photo files and generated thumbnail files.

#### Scenario: Photo metadata references local image
- **WHEN** a photography entry is read from GitHub metadata
- **THEN** the system can resolve the associated local original image or public media URL for rendering

#### Scenario: Photo metadata references local thumbnail
- **WHEN** a photography entry with a thumbnail reference is read from GitHub metadata
- **THEN** the system can resolve the associated local thumbnail image or public media URL for gallery list rendering
