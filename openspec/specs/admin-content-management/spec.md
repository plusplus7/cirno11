# admin-content-management Specification

## Purpose
Define owner-only management of posts, photography, Lab content and profile metadata, including validation and safe editing workflows.

## Requirements

### Requirement: Owner-only admin access
The system SHALL restrict all admin screens and admin API operations to the site owner.

#### Scenario: Unauthenticated user opens admin
- **WHEN** an unauthenticated user opens an admin route
- **THEN** the system requires authentication before showing admin content

#### Scenario: Unauthenticated user calls admin API
- **WHEN** an unauthenticated request calls an admin API endpoint
- **THEN** the system MUST reject the request

### Requirement: Concealed admin entry route
The public UI SHALL NOT expose a visible navigation control to the owner admin screen, and the admin UI SHALL be served from `/plusplus7_admin_portal`.

#### Scenario: Public visitor views site chrome
- **WHEN** a public visitor views shared site navigation or footer chrome
- **THEN** the system does not display an admin navigation link or button

#### Scenario: Owner opens canonical admin route
- **WHEN** the owner opens `/plusplus7_admin_portal`
- **THEN** the system displays the admin authentication or authenticated workspace flow

#### Scenario: Visitor opens legacy admin route
- **WHEN** a visitor opens `/admin`
- **THEN** the system does not display the admin authentication or authenticated workspace flow

### Requirement: Blog post CRUD
The system SHALL allow the owner to create, read, update, and delete blog posts stored as Markdown files.

#### Scenario: Owner saves a new post
- **WHEN** the owner submits a new blog post with frontmatter fields and Markdown body
- **THEN** the system creates a Markdown post in the content store

#### Scenario: Owner updates a post
- **WHEN** the owner edits an existing blog post
- **THEN** the system updates the corresponding Markdown post in the content store

#### Scenario: Owner deletes a post
- **WHEN** the owner deletes a blog post
- **THEN** the system removes the corresponding Markdown post from the content store

### Requirement: Blog draft workflow
The system SHALL support draft blog posts that are editable in admin but excluded from public builds.

#### Scenario: Owner saves draft
- **WHEN** the owner saves a blog post as draft
- **THEN** the system stores the post with `published` set to false

#### Scenario: Owner publishes draft
- **WHEN** the owner publishes a draft blog post
- **THEN** the system stores the post with `published` set to true and makes it eligible for the next public build

### Requirement: Markdown preview
The system SHALL provide Markdown preview for admin blog editing without publishing the post.

#### Scenario: Owner previews Markdown
- **WHEN** the owner requests preview for Markdown content
- **THEN** the system returns rendered preview content without changing the public release

### Requirement: Text editor for Markdown
The admin UI SHALL provide a plain text Markdown editor with preview.

#### Scenario: Owner edits post body
- **WHEN** the owner opens a blog post editor
- **THEN** the system provides a text editing area for Markdown and a way to view rendered preview

### Requirement: Photography CRUD
The system SHALL allow the owner to create, read, update, and delete photography entries using either a multipart image upload or a validated Azure Blob SAS original. Multipart photo upload SHALL preserve the local original file, generate a separate compressed thumbnail, and record both media references. An Azure-backed entry SHALL preserve the remote original URL, store only a derived local thumbnail, and retain a stable photo identity when its SAS is rotated.

#### Scenario: Owner uploads photo
- **WHEN** the owner creates a photography entry with an image file, shooting date, and location
- **THEN** the system accepts the image as a multipart file upload, stores the original image file, generates a separate compressed thumbnail file, and records the metadata

#### Scenario: Owner adds Azure-hosted photo
- **WHEN** the owner creates a photography entry with a valid Azure Blob SAS URL, shooting date, and location
- **THEN** the system reads the Azure original, stores an 800px WebP thumbnail without storing the original on the VPS, and records the Azure original and local thumbnail references

#### Scenario: Owner rotates SAS for the same blob
- **WHEN** the owner replaces only the SAS query for an existing Azure-backed photo and its local thumbnail exists
- **THEN** the system preserves the photo ID and unrelated metadata, saves the new signed URL, and reuses the existing thumbnail

#### Scenario: Owner replaces the Azure source blob
- **WHEN** the owner changes the Azure account, container, or blob pathname for an existing photo
- **THEN** the system preserves the photo ID and regenerates its local thumbnail from the replacement original before saving the source change

#### Scenario: Owner updates photo metadata
- **WHEN** the owner edits a photography entry
- **THEN** the system updates the stored metadata

#### Scenario: Owner deletes photo entry
- **WHEN** the owner deletes a photography entry
- **THEN** the system removes or disables the metadata entry from the public gallery

#### Scenario: Owner uploads a large photo
- **WHEN** the owner uploads a photo larger than 20MB within the configured upload size limit
- **THEN** the system accepts the multipart upload without failing because of base64 JSON body expansion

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

### Requirement: Publish trigger
The admin UI SHALL allow the owner to trigger publication after content changes.

#### Scenario: Owner publishes content changes
- **WHEN** the owner triggers publish from admin
- **THEN** the system starts a public site build and release process

### Requirement: Admin workspace presentation
The admin UI SHALL present authenticated content management at `/plusplus7_admin_portal` as a focused owner workspace rather than a generic stacked form page, and it SHALL provide a visible action for returning to the public homepage.

#### Scenario: Owner opens authenticated admin
- **WHEN** the authenticated owner opens `/plusplus7_admin_portal`
- **THEN** the system displays distinct workspace regions for post editing, content lists, photo management, lab metadata, and publishing

#### Scenario: Owner uses admin on a narrow viewport
- **WHEN** the owner opens `/plusplus7_admin_portal` on a mobile-width viewport
- **THEN** the system preserves usable form controls, readable labels, and non-overlapping workspace sections

#### Scenario: Owner returns to public homepage
- **WHEN** the authenticated owner activates the admin header homepage action
- **THEN** the system navigates to the public blog homepage

### Requirement: Improved admin authentication presentation
The admin authentication screen SHALL clearly present the owner-only entry point without exposing admin content before authentication, and it SHALL display clear feedback when sign-in fails.

#### Scenario: Unauthenticated user opens admin
- **WHEN** an unauthenticated user opens `/plusplus7_admin_portal`
- **THEN** the system displays a polished sign-in view with password input and sign-in action only

#### Scenario: Owner enters an invalid password
- **WHEN** the owner submits an incorrect admin password
- **THEN** the system displays a visible authentication failure message without showing admin content

### Requirement: Markdown editing workspace
The admin post editor SHALL provide a clearer Markdown writing workflow with visible metadata fields, body editing, automatic preview, equal-width editing and preview columns, and save/publish actions.

#### Scenario: Owner edits a post draft
- **WHEN** the owner edits post metadata and Markdown body
- **THEN** the system groups title, slug, date, tags, body, and post actions in a layout that makes the editing workflow clear

#### Scenario: Owner edits Markdown
- **WHEN** the owner changes the Markdown body
- **THEN** the system updates the rendered preview automatically without replacing the editable Markdown body

#### Scenario: Owner loads an existing post
- **WHEN** the owner selects an existing post from the post list
- **THEN** the system updates the editor with that post while keeping the post list and actions accessible

#### Scenario: Owner compares editor and preview
- **WHEN** the owner views the post editor on a desktop-width viewport
- **THEN** the system displays the Markdown editor and rendered preview as equal-width working columns

### Requirement: Admin content list clarity
The admin UI SHALL make existing posts and destructive actions visually distinguishable while keeping the post library compact, placed at the far right of the post workspace, and hideable or showable with one action.

#### Scenario: Owner views post list
- **WHEN** the owner views loaded posts in admin
- **THEN** the system displays each post as a compact row with the post title, or slug when the title is empty

#### Scenario: Owner deletes a post
- **WHEN** the owner views a delete action
- **THEN** the system presents it as a distinct destructive action separate from edit or load actions

#### Scenario: Owner hides post library
- **WHEN** the owner hides the post library
- **THEN** the system removes the post library panel from the workspace while preserving the current draft and a visible control to show the library again

#### Scenario: Owner shows post library
- **WHEN** the owner shows the hidden post library
- **THEN** the system restores the post library at the far right of the post workspace

### Requirement: Photo and lab management presentation
The admin UI SHALL distinguish photo and Lab management from the blog editor. Routine photo and Lab changes, including SAS rotation, SHALL use structured controls. The separate profile JSON editor SHALL support parsing validation, formatting and saving.

#### Scenario: Owner manages photos
- **WHEN** the owner views the photo manager
- **THEN** the system displays a choice between local upload and Azure SAS source fields together with a structured photo list containing thumbnails, titles, source status, and delete controls

#### Scenario: Owner views Azure photo status
- **WHEN** an Azure-backed photo appears in the structured photo list
- **THEN** the system identifies it as Azure-hosted, displays its SAS expiry without displaying the signature, and warns when expiry is within 30 days

#### Scenario: Owner edits Azure photo source
- **WHEN** the owner chooses to update an existing Azure-backed photo
- **THEN** the system provides a structured control to replace or rotate the SAS URL without requiring the photo to be deleted and recreated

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

### Requirement: Publish status presentation
The admin UI SHALL make publish status and build action visible and understandable.

#### Scenario: Owner views publish section
- **WHEN** the owner views the publish controls
- **THEN** the system displays the current publish state and a clear action to trigger a public site build

#### Scenario: Publish state changes
- **WHEN** the publish API returns a new job state
- **THEN** the system updates the displayed publish state without changing the existing publish API contract

### Requirement: Friend link CRUD
The system SHALL allow the owner to create, read, update, and delete friend-link metadata through owner-only admin APIs and structured admin controls. A friend link SHALL include an avatar icon URL, destination URL, display name, and public visibility state.

#### Scenario: Owner views friend-link management
- **WHEN** the authenticated owner opens friend-link management in `/plusplus7_admin_portal`
- **THEN** the admin UI displays structured friend-link form controls and a list of existing friend links with icons, names, URLs, visibility state, and delete controls

#### Scenario: Owner creates a friend link
- **WHEN** the owner submits a friend link with a display name, avatar icon URL, destination URL, and visibility state
- **THEN** the system stores the friend-link metadata and makes enabled entries eligible for the next public build

#### Scenario: Owner deletes a friend link
- **WHEN** the owner deletes a friend link from the structured list
- **THEN** the system removes the friend link from stored metadata

#### Scenario: Invalid friend-link metadata is rejected
- **WHEN** an authenticated admin request submits friend-link metadata that is not an array of valid friend-link items
- **THEN** the system MUST reject the request without replacing stored friend-link metadata

### Requirement: Owner session revocation

服务端 SHALL 在站主退出时撤销当前会话，并继续执行既有的会话有效期及写入 CSRF 校验。旧格式会话 SHALL 在切换后失效。

#### Scenario: Logout invalidates the session
- **WHEN** 站主成功退出
- **THEN** 浏览器 Cookie 被清除，服务端也拒绝已撤销的会话

#### Scenario: Owner signs in after the session format changes
- **WHEN** 客户端带着旧格式会话访问后台
- **THEN** 客户端进入原有登录流程，站主能正常重新登录

### Requirement: Photo decoding accepts only supported raster formats

服务端 SHALL 按实际文件内容限制上传和外部图片解码，拒绝 SVG 和其他不受支持的格式。接受的本地照片 SHALL 保留原图和生成的缩略图，公开原图 SHALL 使用与文件内容一致的扩展名和媒体类型。

#### Scenario: Photo uses a supported raster format
- **WHEN** 站主上传符合大小和像素限制的受支持照片
- **THEN** 服务保留原图并生成可用缩略图

#### Scenario: Photo format is unsuitable or metadata disagrees
- **WHEN** 输入为不受支持的格式，或声明的媒体类型与文件内容不一致
- **THEN** 服务拒绝该输入，且不留下新的公开媒体文件

### Requirement: Independent content editor loading
The admin SHALL load the photography, Lab and friend-link collections independently and open each editor after its own successful read.

#### Scenario: Another admin request fails
- **WHEN** another admin endpoint fails but the collection request succeeds
- **THEN** the editor displays the loaded records and can edit the collection

#### Scenario: Collection read is pending or fails
- **WHEN** a collection is still loading or its own request fails
- **THEN** its edit controls are unavailable
- **AND** a failed read shows a retry action for that collection

### Requirement: Lab catalog version protection
The admin API SHALL require saves to match the version of the Lab catalog read by the editor.

#### Scenario: Save uses the current catalog version
- **WHEN** the owner submits a valid catalog with the token from `Lab-Revision` in `If-Match`
- **THEN** a successful save returns the saved catalog and its current token in `Lab-Revision`
- **AND** response compression preserves the catalog token

#### Scenario: Save uses a missing or stale catalog version
- **WHEN** the save omits the version or its valid version is stale
- **THEN** the API rejects the save with 428 for a missing version or 412 for a stale version, and preserves the saved catalog
- **AND** the editor receiving a 412 offers to reload the catalog and keeps the fields of an unsaved new entry

#### Scenario: New Lab entry uses an existing identity
- **WHEN** the owner tries to add an entry whose generated ID already exists
- **THEN** the editor retains the draft, reports the collision and leaves the existing entry intact

### Requirement: Azure photo SAS safety
The system MUST accept an Azure-hosted photography original only when its source is an HTTPS Azure Blob URL with a blob-scoped, read-only, HTTPS-only SAS, a non-empty signature, and a future expiry. The system MUST NOT include the complete SAS URL or signature in application errors or publish logs.

#### Scenario: Owner submits a safe Azure Blob SAS
- **WHEN** the owner submits a standard Azure Blob URL with `sr=b`, `sp=r`, `spr=https`, a signature, and a future expiry
- **THEN** the system accepts the URL as an Azure photography source and preserves the signed URL for public original-image rendering

#### Scenario: Owner submits an unsafe Azure Blob SAS
- **WHEN** the owner submits an expired token, an account- or container-scoped token, a non-HTTPS URL, or a token with permissions beyond blob read
- **THEN** the system rejects the photography source with field-level validation feedback and does not save the photo metadata

#### Scenario: Azure source processing fails
- **WHEN** validation, remote reading, or thumbnail generation for an Azure photo fails
- **THEN** the system reports a stable error code and redacted blob context without logging the signature or complete query string

### Requirement: Complete post metadata editing
The admin post editor SHALL allow the owner to edit summary and cover metadata in addition to title, slug, date, tags, publication state, and Markdown body.

#### Scenario: Owner edits discovery metadata
- **WHEN** the owner saves a valid summary or cover reference
- **THEN** the stored post and next public build contain the updated values

### Requirement: Structured content validation feedback
The admin API and UI SHALL validate managed content with shared runtime rules and SHALL identify invalid fields without falsely reporting a save.

#### Scenario: Owner enters an invalid post date or slug
- **WHEN** the owner attempts to save the post
- **THEN** the system rejects the save, preserves the editor values, and identifies the invalid field

#### Scenario: Owner creates a duplicate post identity
- **WHEN** the requested slug conflicts with another stored post
- **THEN** the system rejects the save without overwriting either post

### Requirement: Safe post identity update
The admin editor SHALL preserve the original identity of a loaded post and SHALL use an update operation when its slug or date changes.

#### Scenario: Owner renames a post
- **WHEN** the owner successfully changes the slug or date of an existing post
- **THEN** the store contains the new post identity and no stale old-path copy remains

### Requirement: Unsaved edit protection
The admin workspace SHALL warn the owner before discarding a draft that differs from the last loaded or saved value.

#### Scenario: Owner navigates away with unsaved changes
- **WHEN** the owner changes tabs, loads another post, logs out, or leaves the page
- **THEN** the system requires confirmation before discarding those changes

### Requirement: Actionable operation failures
The admin workspace SHALL display visible, operation-specific errors for content loading, saving, deletion, authentication, publication, and rollback failures.

#### Scenario: Content save fails
- **WHEN** the store rejects or cannot complete a save
- **THEN** the UI retains the unsaved values and displays the server-provided actionable error

### Requirement: Publish progress and release management
The admin workspace SHALL poll pending publication, display bounded build logs and recent verified releases, and allow rollback to an eligible release.

#### Scenario: Pending publish finishes
- **WHEN** a publish started by the owner succeeds or fails
- **THEN** the UI updates to the terminal status without requiring a page reload

#### Scenario: Owner selects rollback
- **WHEN** the owner confirms rollback to an eligible verified release
- **THEN** the UI reports the rollback result and identifies the newly active release
