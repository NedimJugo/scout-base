# LLD — Reports

## Definition

`reportDefinitionSchema` (shared):

```jsonc
{
  "entity": "members",            // members | activities | participations | skills | progression | awards | fees | roles
  "columns": ["fullName", "unitName"],
  "filterGroups": [{ "logic": "AND", "conditions": [{ "field": "active", "operator": "eq", "value": "true" }] }],
  "groupLogic": "AND",
  "groupBy": "category",
  "aggregations": [{ "field": "fullName", "op": "count" }],
  "sortBy": "fullName", "sortDir": "asc",
  "chartType": "bar",
  "title": "..."
}
```

Fields per entity are in `REPORT_FIELD_WHITELIST`. The schema rejects any field that is not on the list.

## Execution (`report-engine.service.ts`)

1. `fetchEntityRows` — fetches and flattens the rows for the entity, with unit scope for unit leaders.
2. `matchesFilterGroups` — conditions inside a group with AND/OR, groups combined with `groupLogic`.
3. Grouping and aggregation (`count`, `sum`, `avg`, `min`, `max`) → `chartData` for the chart.
4. Sorting and returning columns with labels and types.

## API (`/api/reports`)

| Method | Route | Description |
|---|---|---|
| GET | `/meta` | Preset reports + the user's templates |
| POST | `/run` | Runs a definition |
| POST | `/export/:format` | `xlsx`, `pdf` (troop letterhead) or `csv` |
| POST/DELETE | `/templates` | Save and delete templates |

Export (`export.service.ts`) uses ExcelJS and pdfmake; the PDF supports č, ć, ž, š, đ.

## Web

`ReportsPage`: preset reports, builder (entity, columns, filter groups, grouping), result with a
chart (`app-chart`), export and print. `?preset=<id>` runs a preset report right away.
