# ADR-0004: JWT in an httpOnly cookie

**Status:** accepted

## Context

The application has one web client on the same domain as the API (behind an nginx proxy).
The token must not be readable from JavaScript, and the server should stay free of session state.

## Decision

After login the API issues a JWT (user data and role) and sets it in an httpOnly cookie
(`SameSite=Lax`, `Secure` when `COOKIE_SECURE=true`, valid for 7 days). An `Authorization: Bearer` header is supported for tools and tests.

## Consequences

- XSS cannot read the token.
- A role change only takes effect after a new login or once the token expires (acceptable at this size).
- Logout clears the cookie; there is no server-side list of revoked tokens.
