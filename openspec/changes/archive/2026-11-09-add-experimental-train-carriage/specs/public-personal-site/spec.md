# Spec Delta

## ADDED Requirements

### Requirement: Optional carriage entry
The site SHALL expose a labeled experimental `/lab/carriage` entry from home and Lab while retaining ordinary home, blog, photo, Lab and about navigation. The ready scene SHALL use a physical return object to `/`, without an external page header or return-link menu. Loading, error, mobile-guidance and missing-return-object states SHALL retain a readable canonical `/blog` fallback link.

#### Scenario: Visitor discovers the experiment
- **WHEN** a visitor opens the existing home or Lab page
- **THEN** an entry identifies the train carriage as an experimental experience
- **AND** ordinary content navigation remains directly usable

#### Scenario: Visitor returns to the archive
- **WHEN** a visitor follows the canonical existing-blog fallback link from a loading, error, mobile-guidance or missing-return-object state
- **THEN** `/blog` opens without requiring scene interaction

#### Scenario: Visitor leaves the ready scene
- **WHEN** a visitor activates the physical return object in the normal fullscreen scene
- **THEN** `/` opens and ordinary homepage document scrolling is restored

#### Scenario: Visitor reloads the experimental address
- **WHEN** a visitor opens or reloads `/lab/carriage` directly
- **THEN** the experiment entry loads rather than an unrelated Lab item or not-found page

### Requirement: Animated homepage carriage entrance
The existing homepage SHALL remain the principal entry and retain its normal article/photo/navigation content. Its current window-side wolf hero picture SHALL become an accessible direct link to `/lab/carriage`, showing a hover/focus invitation. Only outside scenery SHALL pan slowly with smooth alternate turnaround, and the wolf SHALL occasionally blink; poles, shake and sway SHALL be absent from this homepage image.

#### Scenario: Visitor discovers and enters the carriage
- **WHEN** the hero is hovered or keyboard focused
- **THEN** an invitation identifies entry to the carriage
- **AND** activation navigates directly to `/lab/carriage`, while native modified-link behavior remains available

#### Scenario: Homepage movement is immediately perceptible
- **WHEN** a desktop visitor watches the hero for its first two seconds
- **THEN** the scenery moves visibly at the rendered image scale, with smooth turnaround and a stationary interior
- **AND** the invitation uses period-inspired serif lettering, paper and fine-rule detail while retaining legibility and hover/focus behavior

#### Scenario: Motion is reduced or unavailable
- **WHEN** reduced motion is preferred, the tab/image is inactive, or an animation asset fails
- **THEN** the hero remains a readable stable illustration and usable link
- **AND** browsing the homepage without deliberate entrance intent does not load the full carriage module, its data, object sprites or interior artwork

## MODIFIED Requirements

### Requirement: Responsive public layout
The public site SHALL adapt by available width without overlapping text, broken navigation, unreadable content, hidden primary actions, or document-level horizontal overflow. The experimental `/lab/carriage` scene is exempt only from a dedicated mobile composition in its initial version; its mobile guidance notice and canonical existing-blog fallback link MUST remain readable and actionable.

#### Scenario: Visitor uses a narrow viewport
- **WHEN** a visitor opens an existing public route other than `/lab/carriage` on a mobile-width viewport
- **THEN** the system prioritizes page content, stacks or discloses secondary controls, and keeps primary actions, navigation, metadata, images, and article content readable without horizontal overflow

#### Scenario: Visitor uses an intermediate viewport or zooms text
- **WHEN** available layout width falls between the desktop and mobile compositions or an ordinary public page is viewed at 200-percent zoom
- **THEN** components adapt to the available constraints without device detection and without squeezing multi-column content below its readable measure

#### Scenario: Visitor opens the carriage on mobile
- **WHEN** mobile access is detected on `/lab/carriage`
- **THEN** a small dismissible notice directs the visitor to the existing blog without forcing a redirect
- **AND** no mobile-specific carriage composition is required
