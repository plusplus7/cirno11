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
The system SHALL store photography metadata in a structured JSON document in the GitHub content repository, including references to each photo's preserved original and generated thumbnail when available. An Azure-backed photography entry SHALL persist the exact Azure Blob SAS original URL and a deterministic local WebP thumbnail reference without storing the original image binary in GitHub or on the VPS.

#### Scenario: Photo metadata is committed
- **WHEN** the owner creates or updates a photography entry
- **THEN** the system commits the updated photography metadata document to GitHub

#### Scenario: Azure photo metadata is committed
- **WHEN** the owner saves a validated Azure-backed photography entry
- **THEN** the committed metadata preserves the exact signed original URL together with the local thumbnail URL and the entry's existing public metadata

#### Scenario: Azure SAS is rotated
- **WHEN** the owner rotates the SAS query for an unchanged Azure blob
- **THEN** the system commits the replacement signed URL while preserving the photo ID and local thumbnail reference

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
The system SHALL allow GitHub metadata to reference image files stored outside GitHub, including preserved local originals, Azure Blob SAS originals, and generated local thumbnails.

#### Scenario: Photo metadata references local image
- **WHEN** a photography entry is read from GitHub metadata
- **THEN** the system can resolve the associated local original image or public media URL for rendering

#### Scenario: Photo metadata references Azure original
- **WHEN** an Azure-backed photography entry is read from GitHub metadata
- **THEN** the system preserves the complete signed Azure original URL for focused public rendering

#### Scenario: Azure photo metadata references local thumbnail
- **WHEN** an Azure-backed photography entry is read from GitHub metadata
- **THEN** the system resolves its deterministic local WebP URL for gallery and homepage rendering

#### Scenario: Photo metadata references local thumbnail
- **WHEN** a photography entry with a thumbnail reference is read from GitHub metadata
- **THEN** the system can resolve the associated local thumbnail image or public media URL for gallery list rendering

### Requirement: Article metadata is parsed as YAML data

读取本地或 GitHub Markdown 文件时，系统 SHALL 仅接受 YAML 格式的文章元数据，且 SHALL 在调用解析器前拒绝其他语言声明。

#### Scenario: Existing article is readable
- **WHEN** 文章使用既有 YAML 元数据
- **THEN** 站主读取和构建流程按既有规范得到文章字段与正文

#### Scenario: Article declares another metadata language
- **WHEN** 文章声明非 YAML 元数据语言
- **THEN** 读取返回可定位到该文章的受控错误，且该内容不会交给可执行解析器

### Requirement: Runtime content schema validation
The GitHub and local content stores MUST validate posts and managed JSON documents before accepting writes or returning them for a public build.

#### Scenario: Stored metadata is malformed
- **WHEN** a build reads metadata that violates the shared schema
- **THEN** the build fails with the document path and validation reason instead of silently publishing partial content

### Requirement: Unique post identity
The content store MUST prevent duplicate normalized public slugs and conflicting target paths.

#### Scenario: Two source files resolve to one slug
- **WHEN** the content store lists posts with duplicate normalized slugs
- **THEN** it reports a content integrity failure and the public build does not proceed

### Requirement: Conflict-aware GitHub writes
The GitHub content store SHALL translate stale-SHA or concurrent update failures into a content conflict result that does not claim the owner's edit was saved.

#### Scenario: GitHub content changes during editing
- **WHEN** the owner saves against a stale source revision
- **THEN** the system preserves the newer repository content and returns a conflict the UI can display

### Requirement: Safe post path move
The content store SHALL support moving an existing post to a new validated date/slug path while preventing silent data loss.

#### Scenario: Post path move succeeds
- **WHEN** the owner updates a post identity and the target is available
- **THEN** the new document is written and verified before the old document is removed

#### Scenario: Post path cleanup fails
- **WHEN** the new document is written but the old document cannot be removed
- **THEN** the operation reports an incomplete move and subsequent publication is blocked by duplicate identity validation
