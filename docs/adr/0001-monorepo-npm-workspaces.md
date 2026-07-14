# ADR-0001: Monorepo with npm workspaces

**Status:** accepted

## Context

The application has an API, a web client and domain rules that both of them need (age and categories,
phone validation, LZV order). If the rules exist twice, sooner or later they drift apart.

## Decision

One repository with npm workspaces: `packages/shared`, `apps/api`, `apps/web`.
The shared package is built to `dist` and the others use it as a regular dependency (`@scout-base/shared`).

## Consequences

- A rule change is one commit and shows up on both the API and the web right away.
- One `package-lock.json`, one TypeScript version.
- Shared has to be built before the API and the web (the order is in the root `build` script).
- Nx/Turborepo are not needed at this project size; they can be added later if the build gets slow.
