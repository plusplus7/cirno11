## ADDED Requirements

### Requirement: Standalone Mysterious Space lab game
The public site SHALL serve the existing Mysterious Space game as standalone same-origin HTTPS documents under `/lab/mysterious_space/`, preserving both puzzles, keyboard controls, the completion document and local image, font and Three.js dependencies. Navigation into this directory SHALL use native document navigation, and later static publishes SHALL retain these documents and assets.

#### Scenario: Visitor enters the standalone game
- **WHEN** a visitor activates the game's entry from the Lab page or home Lab selection
- **THEN** the browser loads the standalone game document at the same HTTPS origin rather than substituting the SPA shell, and its dependencies use that origin

#### Scenario: Visitor plays an existing puzzle
- **WHEN** a visitor opens either preserved puzzle
- **THEN** its original keyboard controls and rendering dependencies remain available, and the completion document remains reachable

#### Scenario: Owner republishes the site
- **WHEN** the owner creates a later verified static release
- **THEN** the game directory and local dependencies remain in that release without changing unrelated Lab metadata or disabling the ordinary site's routing
