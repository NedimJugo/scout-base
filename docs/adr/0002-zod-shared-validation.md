# ADR-0002: Zod schemas as shared validation

**Status:** accepted

## Context

The member form has non-trivial rules: a minor must have a parent, the join date
cannot be before the date of birth, the phone must be a valid BiH number. Messages have to be
in Bosnian and identical in the form and in the API response.

## Decision

All input schemas are Zod schemas in `packages/shared`. The API uses them to `parse` requests,
and the web uses them to validate the form before submitting. Normalisation (e.g. phone to E.164) is part of the schema.

## Consequences

- One place for rules and messages.
- Types (`z.infer`) are shared between client and server.
- Rules that need the database (duplicates, overlapping terms) stay in the API.
