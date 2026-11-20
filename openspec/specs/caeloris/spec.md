# caeloris Specification

## Purpose
提供杂物间轨迹查看器，让访客浏览站主公开路线的地图、海拔和星图，也能在自己的浏览器查看本地文件。后台负责公开路线的上传、改名与撤下。

## Requirements

### Requirement: Owner-managed public track viewer
The site SHALL provide a read-only Caeloris viewer in Lab and authorize track mutations only through the owner session and mutation checks.

#### Scenario: Owner publishes a track
- **WHEN** the owner uploads a supported file and confirms its coordinate system
- **THEN** the visitor can browse the track, elevation profile and sky for the selected place and time

#### Scenario: Anonymous visitor
- **WHEN** a visitor browses Caeloris
- **THEN** the visitor can browse public tracks and open local files, and the server rejects unauthenticated uploads, renames and withdrawals

#### Scenario: Owner renames a published route
- **WHEN** the authenticated owner submits a valid name for a published route
- **THEN** the public route list and detail show the new name with the same route ID and geometry

#### Scenario: Owner withdraws an upload
- **WHEN** the authenticated owner withdraws an uploaded file
- **THEN** its original and all routes from the file are removed, and the withdrawn routes are no longer available through the public APIs

#### Scenario: Empty public collection
- **WHEN** no owner-uploaded tracks are available
- **THEN** the viewer shows an empty collection

### Requirement: Browse private local files
Visitors SHALL be able to open supported track files in their browser and view the route, elevation and sky without transmitting private file content or coordinates.

#### Scenario: Open a local track
- **WHEN** a visitor chooses a supported file and its source coordinate system
- **THEN** the viewer marks the track as local, renders it without online tiles, and discards it when the page reloads
