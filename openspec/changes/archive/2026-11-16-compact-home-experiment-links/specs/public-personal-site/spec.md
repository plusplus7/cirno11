# Spec Delta

## ADDED Requirements

### Requirement: Compact homepage experiment navigation
The homepage SHALL replace the two long experimental entry sentences with small carriage and radio icon links immediately after its article/photo/about archive links. The icons SHALL open `/lab/carriage` and `/lab/reading-radio`, expose names identifying them as experiments on hover/focus and to assistive technology, and provide at least 44px targets without horizontal overflow.

#### Scenario: Visitor chooses an experiment
- **WHEN** a visitor views homepage archive navigation
- **THEN** carriage and radio icon links appear to the right of the ordinary archive links, the long entry sentences are absent, and existing destinations and the hero carriage entrance remain usable

#### Scenario: Visitor navigates by keyboard
- **WHEN** either icon link receives keyboard focus
- **THEN** its name is visible, focus is clearly indicated, and Enter opens the matching experiment while modified-link behavior remains native

### Requirement: Restrained experiment icon motion
The icons SHALL animate subtly while visible, pause when offscreen or the document is hidden, and remain static with reduced-motion preferences. The icons SHALL not load experiment modules or artwork merely by appearing on the homepage.

#### Scenario: Motion is available
- **WHEN** the icons are visible in an active document without reduced-motion preference
- **THEN** the carriage and radio visibly animate without changing navigation layout

#### Scenario: Motion is inappropriate
- **WHEN** reduced motion is requested, the icons leave the viewport, or the document is hidden
- **THEN** their animation stops while the links remain usable
