# ADR-0008: Two-step Excel import without guessing

**Status:** accepted

## Context

The existing file has combined values ("Plivač (2024-08-06), Izletnik (2024-08-07)"),
typos in statuses, phone numbers in various formats and names that are spelled slightly differently
across sheets. Wrongly merging two people is worse than a manual check.

## Decision

- `preview` parses the whole file and returns a summary without writing anything to the database.
- `commit` runs the same analysis, then writes the data. Catalogs are upserted, so running it
  again does not create duplicate catalog entries.
- A name is linked only on an exact match (with or without a nickname). Similar names
  (Levenshtein ≤ 2) and invalid data go to a list for manual review.

## Consequences

- The user sees exactly what will happen before it happens.
- Some data deliberately stays for manual entry.
- The write is not a single transaction: the import is meant for an empty database, and if it fails halfway,
  the database should be restored from a backup and the import run again.
