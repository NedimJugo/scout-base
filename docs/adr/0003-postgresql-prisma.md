# ADR-0003: PostgreSQL and Prisma

**Status:** accepted

## Context

The data is strongly relational (member ↔ parents M:N, unit history, role terms,
participation). Foreign keys and unique constraints are needed to keep it consistent.

## Decision

PostgreSQL as the database, Prisma as the ORM and migration tool. The schema is in `apps/api/prisma/schema.prisma`,
migrations are versioned in the repository and applied with `prisma migrate deploy`.

## Consequences

- Typed queries in the API and a clear history of schema changes.
- The same Postgres is used locally and in Docker.
- More complex reports are computed in the application over fetched rows (see ADR-0007), not with hand-written SQL.
