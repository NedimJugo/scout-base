# LLD — Authentication and roles

## Login flow

1. `POST /api/auth/login` — `loginSchema` (shared), password check (bcrypt), the user must be active.
2. The API signs a JWT with `{ id, email, firstName, lastName, role, unitId }` and sets the `scout_base_token` cookie.
3. `GET /api/auth/me` returns the current user; the web calls it on startup (`AuthService.ready`).
4. `POST /api/auth/logout` clears the cookie.

## Permission checks in the API

- `authenticate` (`lib/auth.ts`) reads the token from the cookie or the `Authorization: Bearer` header.
- `requireRoles(...)` for routes that need a specific role.
- `lib/privacy.ts`:
  - `canViewContacts` — every role except `READ_ONLY`,
  - `getUnitScopeFilter` — a unit leader gets a `currentUnitId` filter on every member query,
  - `assertUnitAccess` — blocks access to a member from another unit (`UNIT_SCOPE_FORBIDDEN`).

| Action | ADMIN | TROOP_LEADER | UNIT_LEADER | READ_ONLY |
|---|---|---|---|---|
| View members | all | all | own unit | all, without contacts |
| Create / edit members | ✓ | ✓ | own unit | – |
| Restore an archived member | ✓ | ✓ | – | – |
| Awards and roles | ✓ | ✓ | – | – |
| Catalogs and users | ✓ | – | – | – |
| Audit log | ✓ | ✓ | – | – |

## Errors

All errors go through `sendError` (`lib/errors.ts`) in the shape `{ code, message, fieldErrors? }`.
Zod errors become `400 VALIDATION_ERROR` with per-field `fieldErrors`, in Bosnian.

## Audit

`logAudit` (`lib/audit.ts`) records `CREATE`, `UPDATE`, `DELETE`, `RESTORE`, `IMPORT` and `BULK`
with old and new values. Viewer: `GET /api/admin/audit-logs`.
