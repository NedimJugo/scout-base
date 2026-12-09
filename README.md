# Scout Base — field journal and records for a scout troop

Full-stack web application (monorepo: Angular + TypeScript + Fastify + Prisma + PostgreSQL) for keeping a scout troop's records: members, parents/guardians (M:N), units and the history of moves between them, roles, activities, skills, LZV progression, awards/decorations, membership fees, a dynamic report builder with export (Excel, PDF on the troop letterhead, CSV), a one-time import from `Scout_Base.xlsx`, access roles and an audit log.

The application UI is in Bosnian, since it is built for a troop in Bosnia and Herzegovina.

---

## Monorepo layout

```text
scout-base/
├── packages/shared/     # Shared Zod validation schemas, age/LZV rules, normalisers, report DSL whitelist
├── apps/api/            # Fastify 5 + Prisma 6 + PostgreSQL + ExcelJS + PDFMake
├── apps/web/            # Angular 21 (standalone, signals, zoneless) + Tailwind (custom tokens) + in-house SVG charts and tables
├── data/               # Local Scout_Base.xlsx (not in the repository: personal data)
├── docs/               # HLD, ADR and LLD documentation
├── scripts/            # Backup scripts (sh/ps1) and the synthetic Scout_Base.xlsx generator
└── docker-compose.yml   # One-command startup: PostgreSQL + API + Web
```

## Documentation

- [HLD](docs/hld.md) — system overview, roles, architecture, security and deployment
- [ADR](docs/adr/) — architecture decisions and why they were made
- [LLD](docs/lld/) — module details (data model, roles, members, LZV, reports, import)

> The project was developed locally and moved to GitHub in December 2026. The commit history is
> organised by feature (one branch per area), and further work goes through pull requests.

---

## ERD (normalised database schema)

```mermaid
erDiagram
  users ||--o{ audit_logs : writes
  users ||--o{ report_templates : creates
  units ||--o{ users : scopes_leader
  units ||--o{ members : current_unit
  units ||--o{ member_unit_history : tracks
  members ||--o{ member_unit_history : belongs
  members ||--o{ member_guardians : has
  guardians ||--o{ member_guardians : parents
  members ||--o{ member_roles : holds
  roles ||--o{ member_roles : defines
  activity_types ||--o{ activities : categorizes
  activities ||--o{ activity_participants : includes
  members ||--o{ activity_participants : attends
  members ||--o{ member_skills : earns
  skills ||--o{ member_skills : catalog
  members ||--o{ member_progression : achieves
  progression_levels ||--o{ member_progression : ordered_catalog
  members ||--o{ member_awards : receives
  awards ||--o{ member_awards : catalog
  members ||--o{ membership_fees : pays
```

---

## Getting started

### 1. With Docker Compose (recommended)

```bash
cp .env.example .env
docker compose up --build
```

- Frontend (web): **http://localhost:8080**
- Backend API: **http://localhost:3001/api/health**
- PostgreSQL: `localhost:5432`

The `api` container runs the Prisma migrations and `seed.ts` automatically (creates catalogs and users, and imports `data/Scout_Base.xlsx` if it exists, otherwise synthetic demo data).

### 2. Local development (Node without Docker)

```bash
npm install
cp .env.example .env
# Point DATABASE_URL in .env at your PostgreSQL instance

npm run build -w packages/shared
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

- Frontend dev server: **http://localhost:5173**
- API server: **http://localhost:3001**

---

## Demo accounts (after seeding)

| Role | Email | Password | Permissions |
|---|---|---|---|
| **Admin** | `admin@scoutbase.ba` | `ScoutAdmin2026!` | Everything, including users, catalogs and the audit log |
| **Troop leader** | `starjesina@scoutbase.ba` | `Scout2026!` | Everything except managing users and catalogs |
| **Unit leader (Vidre)** | `vidre@scoutbase.ba` | `Scout2026!` | Sees and edits only members of the *Vidre* unit |
| **Read only** | `pregled@scoutbase.ba` | `Scout2026!` | Browses the records without phone numbers or parent contacts |

---

## Tests

```bash
# Unit tests (validation, age/categories, BiH phone numbers, LZV order) + API and Excel/PDF tests
npm test

# TypeScript check for the whole monorepo (strict, no any)
npm run typecheck

# Production build of all packages
npm run build

# Playwright E2E test (needs the API and web running)
npm run test:e2e
```

---

## Database backup and restore (PostgreSQL)

**Linux / macOS:**
```bash
./scripts/backup-db.sh ./backups
```

**Windows (PowerShell):**
```powershell
.\scripts\backup-db.ps1 -BackupDir .\backups
```

**Restore from a backup (Docker):**
```bash
gunzip -c backups/scout_base_YYYYMMDD_HHMMSS.sql.gz | docker exec -i scout-base-db psql -U scoutbase -d scout_base
```

---

## Excel file analysis and issues found (handled during import)

- **140 rows in `Clanovi`**: the typos `Izvđač` → `Izviđač` and `Poletarci i pcelice` → `Poletarci i pčelice` are fixed automatically; the `Godine` (age) and `Kategorija` (category) columns are no longer stored statically (which removes the `"126 godina"` error for members without a date of birth).
- **Phone normalisation**: all valid BiH numbers (e.g. `061-100-200`, `060/100/2003`) are normalised to E.164 (`+387…`) and displayed as `061 100 200`. Invalid entries (e.g. a number with too many digits) and placeholders (`--`, `fali`) are collected in a report for review.
- **M:N guardians**: parents with several children in the troop are merged into a single guardian record by phone number.
- **Ambiguous matches**: names that do not match exactly (e.g. one letter different between `ClanoviPO` and `Clanovi`, or the same name with and without a nickname) are never guessed; they are listed in the **import report for manual review**.

---

## Suggested priorities for the next phase

1. **Priority 1 — Meeting attendance (mobile check-in)**: the most day-to-day value for unit leaders in the field; shows the attendance rate on the member profile and on the dashboard.
2. **Priority 2 — Camps (registrations, fees, transport, meals and health notes with consent)**: critical for children's safety and for organising summer/winter camps.
3. **Priority 3 — Progress checklist for skills and LZV**: tracks partially completed requirements before the patch is awarded.
4. **Priority 4 — Documents (uploading scanned parental consents and competition results)**: attaches the paper trail directly to the member/activity profile.
5. **Priority 5 — Equipment inventory (tents, backpacks, ropes: check-outs and returns)**: useful for the troop's quartermaster before every bigger event.
6. **Extra idea — Automatic membership cards (QR code)** for quick check-in at meetings and competitions.
