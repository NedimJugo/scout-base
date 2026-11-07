# LLD — Excel import

## Input

`Scout_Base.xlsx` with 11 sheets: `Clanovi`, `Aktivnosti`, `Role`, `ArhivaFunkcija`,
`ClanoviAktivnosti`, `ClanoviVjestarstva`, `PriznanjaOdlikovanja`, `ClanoviPO`, `Vještarstva`,
`LZV`, `ClanoviLZV`. Sheets are looked up by approximate name.

## Steps (`excel-import.service.ts`)

1. `parseScoutBaseWorkbook` — reads all sheets into an intermediate structure:
   - dates from Excel serial numbers and text,
   - `parseTimedListString` splits "Name (YYYY-MM-DD), Name (YYYY-MM-DD)",
   - the nickname is split off the last name ("Delić - Mido"),
   - known status typos are fixed, units and phone numbers are normalised.
2. `matchMemberByName` — exact match (with or without a nickname); a Levenshtein ≤ 2 similarity
   is reported as `near_miss` and never merged automatically.
3. `previewExcelImport` — summary (`counts`, `flaggedItems`, first 25 members) without writing.
4. `commitExcelImport` — writes catalogs (upsert), members, guardians, participation, progress and awards.

People from `ClanoviPO` who do not exist in `Clanovi` are created as historical (inactive) members.

## API

`POST /api/import/excel/preview` and `POST /api/import/excel/commit` (multipart, up to 15 MB,
admin/troop leader).

## Demo data

`apps/api/src/dev/sample-workbook.ts` generates a synthetic file in the same format
([ADR-0009](../adr/0009-synthetic-demo-data.md)); `npm run data:generate-xlsx` writes it to `data/`.
