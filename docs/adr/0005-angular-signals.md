# ADR-0005: Angular with signals and in-house UI components

**Status:** accepted

## Context

The web client is an admin panel with many forms, tables and filters. What matters is strict typing
in templates, a clear structure and a small number of external dependencies to maintain.

## Decision

- Angular with standalone components, signals and zoneless change detection.
- Reactive Forms for complex forms, validated with the same Zod schemas as the API.
- Small in-house UI components (button, modal, table, chart) instead of a UI library,
  because the design is specific and the components needed are simple.
- A small in-house data fetching layer (cache by key and invalidation) instead of another library.

## Consequences

- `strictTemplates` catches template errors at build time.
- Fewer dependencies, but we maintain the components (table, chart) ourselves.
- Lazy routes keep the initial bundle small.
