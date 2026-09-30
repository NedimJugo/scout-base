# ADR-0006: LZV order with a deliberate override

**Status:** accepted

## Context

LZV levels are earned in order (flights, stars, knight). In practice there are exceptions: a member transfers
from another troop, or the troop staff decides otherwise. A hard block would push people to work around the system.

## Decision

The API rejects skipping a level with the code `LZV_ORDER_OVERRIDE_REQUIRED`. The user can then
deliberately confirm an exception and add a reason (if none is given, the warning text is stored); the record is marked as an exception and goes to the audit log.
A duplicate level and a level dated before the join date are never allowed.

## Consequences

- The usual case is protected, and exceptions are visible and explained.
- The rule lives in `packages/shared` (`validateProgressionAssignment`) and is covered by tests.
