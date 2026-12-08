# Scout Base — High-Level Design

This document describes the system at a high level and is extended as the system grows.
Individual architecture decisions live in the [ADR](adr/) records, and module details in the [LLD](lld/) documents.

## Context and goals

The troop currently keeps its records in a single Excel file with 11 sheets (members, activities, skills,
LZV, awards, roles...). The file is copied around by hand, data gets duplicated, and mistakes
(wrong dates, phone numbers in different formats, the same person entered twice) go unnoticed.

The goal is a web application that:

- keeps one validated record of members, parents and activities,
- calculates age, category and the suggested unit automatically instead of having them typed in,
- enforces the troop's rules (LZV level order, one person per role, parental consent),
- produces reports for meetings and the scout association without copying data by hand,
- imports the existing Excel file once and clearly shows what could not be imported automatically.

Out of scope (for now): a mobile app, online fee payments, communication with parents.

## Users and roles

| Role | What they do |
|---|---|
| Admin | Manages users and catalogs, has access to everything |
| Troop leader | Runs the whole troop, assigns awards and roles |
| Unit leader | Sees and edits only the members of their own unit |
| Read only | Browses the records without contact details |

## Architecture

```text
┌──────────────┐   HTTPS/JSON    ┌──────────────┐    SQL     ┌──────────────┐
│  Web client  │ ──────────────▶ │   REST API   │ ─────────▶ │  PostgreSQL  │
│    (SPA)     │ ◀────────────── │   (Node.js)  │ ◀───────── │              │
└──────────────┘                 └──────────────┘            └──────────────┘
        ▲                                ▲
        └──────── packages/shared ───────┘
           (validation and domain rules)
```

- **packages/shared** — Zod schemas and pure domain rules (age, categories, LZV, phone numbers).
  The same code validates the form in the browser and the request on the server.
- **apps/api** — REST API, authentication, business rules that need the database, reports and import.
- **apps/web** — SPA for the troop's members.
- Everything lives in one repository (npm workspaces), see [ADR-0001](adr/0001-monorepo-npm-workspaces.md).

## Data model (overview)

The central entity is the **member**. Grouped around it are:

- **organisation** — units, history of moves between units, roles and terms,
- **parents/guardians** — an M:N relation, because one parent can have several children in the troop,
- **progress** — skills, LZV levels, awards and decorations,
- **activities** — competitions, trips, camps and member participation,
- **membership fees** — one record per member and year,
- **system** — application users, saved report templates and the audit log.

Catalogs (units, roles, skills, LZV levels, awards, activity types) are database tables
rather than enum values, so the troop can change them without a new release.
Members are never physically deleted (soft delete), so the history stays complete.

Details: [LLD — data model](lld/data-model.md), database decision: [ADR-0003](adr/0003-postgresql-prisma.md).

## Security and privacy

The records include data about minors, so privacy is a requirement, not an extra:

- login with email and password (bcrypt), session as a JWT in an httpOnly cookie ([ADR-0004](adr/0004-jwt-httponly-cookie.md)),
- permissions are checked on the server for every request; the frontend only hides what the user is not allowed to do anyway,
- a unit leader is restricted to their own unit at the database query level,
- the read-only role never receives phone numbers, emails or parent contacts,
- every change to the records is written to the audit log (who, what, when, old and new values).

Details: [LLD — authentication and roles](lld/auth-and-roles.md).

## Frontend

The web client is an Angular SPA ([ADR-0005](adr/0005-angular-signals.md)):

- standalone components, signals and zoneless change detection,
- every page is lazy loaded, so the initial bundle stays small,
- a small in-house data fetching layer (cache by key, invalidation after mutations),
- forms use the same Zod schemas as the API, so error messages are identical in both places,
- a "field journal" visual identity: Tailwind with custom tokens, light and dark theme.

In development the Angular dev server proxies `/api` to the API; in production nginx does that.

## Reports

Reports are the main reason the records are kept at all (meetings, the scout association, competitions).
Instead of a dozen hand-written reports there is a single **report engine**:

- a report is a JSON definition: entity, columns, filter groups (AND/OR), grouping, aggregation and chart,
- allowed fields and operators are whitelisted in the shared package ([ADR-0007](adr/0007-report-dsl-whitelist.md)),
- the troop's preset reports are just predefined definitions,
- the result can be exported to Excel, PDF (troop letterhead) or CSV, or saved as a template.

Details: [LLD — reports](lld/reports.md).

## One-time Excel import

The existing `Scout_Base.xlsx` is imported in two steps ([ADR-0008](adr/0008-excel-import-dry-run.md)):
first an analysis without writing to the database, then a confirmation. The import never guesses: similar names,
invalid phone numbers and unclear rows end up on a list for manual review.

The real records never go into the repository; for development and tests there is a generator
of synthetic data in the same format ([ADR-0009](adr/0009-synthetic-demo-data.md)).

Details: [LLD — Excel import](lld/excel-import.md).

## Deployment

```text
docker compose
├── postgres   (postgres:17, volume scout_base_pgdata)
├── api        (Node 22; on start: prisma migrate deploy + seed)
└── web        (nginx: static Angular build + proxy /api → api:3001)
```

- One command (`docker compose up --build`) brings up the whole system.
- Configuration goes through environment variables (`.env.example` is the starting point).
- Migrations run automatically when the API container starts; the seed is idempotent.

## Backup and recovery

- `scripts/backup-db.sh` / `scripts/backup-db.ps1` create a compressed, timestamped `pg_dump`.
- Restoring is described in the README; the recommendation is a daily backup and a periodic restore test.

## Known limitations and next steps

- CI pipeline (build, tests and e2e on every pull request).
- E2E tests only cover creating a member; reports and import need coverage too.
- No notifications to parents (out of scope for the first version).
