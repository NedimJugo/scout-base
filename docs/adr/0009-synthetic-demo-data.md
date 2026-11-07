# ADR-0009: Synthetic demo data instead of real records

**Status:** accepted

## Context

Development, tests and demos need a realistic `Scout_Base.xlsx`. The real records contain names,
dates of birth and phone numbers of children and parents, and must never end up in the repository.

## Decision

- `apps/api/src/dev/sample-workbook.ts` generates a synthetic file in the same format (deterministic seed),
  with the same kinds of problems as the real file (typos, an invalid phone, similar names, nicknames).
- Import tests use the generated file from memory.
- `data/*.xlsx` is in `.gitignore`; the seed imports a local file if one exists, otherwise the synthetic data.

## Consequences

- The repository can be public.
- Tests do not depend on a file that only exists on one machine.
