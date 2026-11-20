# owner-access-security Specification

## Purpose
Protect the owner workspace with production credential checks, expiring sessions, request validation, and safe response headers.

## Requirements

### Requirement: Production credential validation
The server MUST reject production startup when owner credentials or session secrets are missing, default-valued, or below the configured minimum strength.

#### Scenario: Production uses development defaults
- **WHEN** the server starts in production with a known default password or session secret
- **THEN** startup fails with a configuration error before accepting requests

### Requirement: Expiring owner sessions
Owner sessions SHALL be signed, SHALL include an expiry time, and MUST be rejected after expiry or when the signature is invalid.

#### Scenario: Owner session expires
- **WHEN** an expired session cookie is presented to an owner-only endpoint
- **THEN** the API returns an unauthenticated response and does not perform the operation

### Requirement: Login abuse control
The owner login endpoint SHALL throttle repeated failed attempts per client address within a bounded time window.

#### Scenario: Client repeatedly submits invalid credentials
- **WHEN** failed attempts exceed the configured threshold
- **THEN** further login attempts receive a throttled response until the retry window permits another attempt

### Requirement: Protected admin mutations
The system MUST require authenticated, same-origin, CSRF-authorized requests for state-changing owner API operations.

#### Scenario: Cross-origin site submits a mutation
- **WHEN** a request with an owner cookie lacks the required trusted origin or CSRF proof
- **THEN** the API rejects it without modifying content or releases

### Requirement: Security response headers
The server SHALL apply security headers appropriate for the public media and owner API routes without preventing intended static-site behavior.

#### Scenario: Client receives an API response
- **WHEN** any API endpoint responds
- **THEN** the response includes the configured content, framing, sniffing, and referrer protections

### Requirement: Owner logout
The authenticated admin workspace SHALL provide a visible logout action that invalidates the browser session cookie.

#### Scenario: Owner logs out
- **WHEN** the owner activates logout
- **THEN** the server clears the session and the UI returns to the owner sign-in view
