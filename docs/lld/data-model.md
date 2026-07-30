# LLD — Data model

Schema: `apps/api/prisma/schema.prisma`. All IDs are UUIDs, columns are `snake_case` in the database.

## Organisation and members

| Table | Description | Key constraints |
|---|---|---|
| `units` | Units with an age range, colour and icon | `name` unique |
| `members` | Troop members | `legacy_excel_id` unique (link to Excel), soft delete via `deleted_at` |
| `member_unit_history` | History of moves between units | `is_manual_override` when the unit differs from the one suggested by age |
| `guardians` | Parents / guardians | index on `phone` (linking siblings) |
| `member_guardians` | M:N member ↔ guardian with relation type | (`member_id`, `guardian_id`) unique |
| `roles`, `member_roles` | Roles and terms | `is_unique_active`: only one active person |

Age and category are **not stored**; they are computed from the date of birth (`packages/shared/domain/age-rules.ts`).
That way there are no stale values like in Excel.

## Activities

- `activity_types` — catalog (competition, trip, camp...).
- `activities` — name, type, period, location, organiser.
- `activity_participants` — participation with a role (participant, leader, assistant); (`member_id`, `activity_id`) unique.

## Progress

| Table | Constraint |
|---|---|
| `skills` / `member_skills` | the same skill only once per member |
| `progression_levels` / `member_progressions` | `order` unique; a level once per member; `is_override` + `override_reason` |
| `awards` / `member_awards` | the same award once per member |

## Fees and system

- `membership_fees` — one record per (`member_id`, `year`), status and payment method.
- `users` — application users, role and (for unit leaders) the assigned unit.
- `report_templates` — saved JSON report definitions per user.
- `audit_logs` — action, entity, old/new values and user.

## Migrations

Migrations are in `apps/api/prisma/migrations` and are applied with `npm run db:migrate`
(`prisma migrate deploy`). The schema is never changed by hand in the database.
