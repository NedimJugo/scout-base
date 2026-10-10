# ADR-0007: Reports as a JSON definition over a field whitelist

**Status:** accepted

## Context

The troop keeps asking for new lists ("active Vidre without a paid fee", "who has the second star").
Writing a new endpoint for every report does not scale, and free-form SQL from the client is not an option.

## Decision

A report is a JSON definition (`reportDefinitionSchema`): entity, columns, filter groups,
grouping, aggregation, sorting and chart. Fields and operators are whitelisted per entity
in the shared package. The API fetches the rows for the entity (respecting role restrictions), then filters, groups
and aggregates in the application.

## Consequences

- No SQL injection and no access to fields outside the whitelist (e.g. `passwordHash`).
- Preset reports and user templates share the same format.
- In-memory processing is enough for one troop's number of records; larger data sets would need
  the definition translated to SQL.
