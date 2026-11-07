# Spec Delta

## ADDED Requirements

### Requirement: Optional carriage entry
The existing site SHALL expose a clearly labeled experimental carriage entry at `/lab/carriage` from the public home and Lab pages. The current home and canonical blog, photo, Lab, and about routes SHALL remain available without entering the carriage. The experiment SHALL retain a visible return link to the existing blog.

#### Scenario: Visitor discovers the experiment
- **WHEN** a visitor opens the existing home or Lab page
- **THEN** an entry identifies the train carriage as an experimental experience
- **AND** ordinary content navigation remains directly usable

#### Scenario: Visitor returns to the archive
- **WHEN** a visitor follows the existing-blog link from the experiment
- **THEN** `/blog` opens without requiring scene interaction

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
- **AND** browsing the homepage does not load the full carriage module, its data, object sprites or interior artwork

## MODIFIED Requirements

### Requirement: Responsive public layout
The existing public site SHALL adapt to desktop and mobile viewports without overlapping text, broken navigation, or unreadable content. The experimental `/lab/carriage` scene is exempt from a dedicated mobile layout in its initial version, but its mobile guidance notice and existing-blog link MUST remain readable and actionable.

#### Scenario: Visitor uses a narrow viewport
- **WHEN** a visitor opens an existing public route other than `/lab/carriage` on a mobile-width viewport
- **THEN** the system stacks navigation, lists, metadata, images, and article content into a readable layout without horizontal overflow

#### Scenario: Visitor opens the carriage on mobile
- **WHEN** mobile access is detected on `/lab/carriage`
- **THEN** a small dismissible notice directs the visitor to the existing blog without forcing a redirect
- **AND** no mobile-specific carriage composition is required
