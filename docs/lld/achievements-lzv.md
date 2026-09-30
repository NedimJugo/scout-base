# LLD — Skills, LZV, awards and roles

API: `/api/achievements/{skills|progression|awards|roles}` (GET list, POST assign, DELETE remove).

## Common rules

- The date earned/assigned cannot be before the join date (`VALIDATION_ERROR`).
- The same skill, LZV level or award cannot be assigned twice (`409`).
- Only admins and troop leaders assign awards and roles.

## LZV order

`validateProgressionAssignment` (shared) checks:

1. that the member does not already have the level,
2. that they have all previous levels (`order`),
3. that the date is not before the date of the previous level.

When a previous level is missing, the API returns `409 LZV_ORDER_OVERRIDE_REQUIRED`. The web then shows a warning
and a reason field; repeating the request with `overrideException: true` saves the record with `is_override`.
See [ADR-0006](../adr/0006-lzv-order-override.md).

## Roles

- Terms of the same member in the same role must not overlap (`ROLE_OVERLAP`).
- A role with `is_unique_active` (e.g. troop leader) can only have one active person (`UNIQUE_ROLE_CONFLICT`).
