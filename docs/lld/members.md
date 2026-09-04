# LLD — Members and guardians

## API (`/api/members`)

| Method | Route | Description |
|---|---|---|
| GET | `/` | List with search, filters, sorting and pagination |
| GET | `/:id` | Profile: member, guardians, progress, fees and timeline |
| POST | `/` | Create a member with guardians |
| PUT | `/:id` | Update; a unit change adds a record to the unit history |
| DELETE | `/:id` | Soft delete (archive) |
| POST | `/:id/restore` | Restore an archived member (admin/troop leader) |
| POST | `/bulk` | Bulk actions on selected members |

## Rules

- Input validation: `createMemberSchema` / `updateMemberSchema` from the shared package.
- A minor must have at least one guardian with a phone number.
- The unit is suggested from age; manually picking another unit is recorded as `is_manual_override`.
- **Duplicates:** before creating, the API looks for a member with the same name and date of birth. If one exists,
  it returns `409 DUPLICATE_WARNING`, and the user can confirm the entry.
- **Guardians:** an existing guardian with the same normalised phone number is reused,
  so siblings share one guardian record.
- Contacts are stripped from responses for the `READ_ONLY` role.

## Web

- `MembersPage` — table (`app-data-table`) with column picker, filters, bulk actions and CSV export.
- `MemberFormModalComponent` — Reactive Form + `createMemberSchema`; errors are shown per field
  (`guardians.0.phone`...), and validation reruns on every change after the first submit.
- `MemberProfilePage` — the "scout record book": LZV, skills, timeline, contacts, fees, roles.
