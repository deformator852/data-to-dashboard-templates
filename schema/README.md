# data.json contract

`data.json` describes itself, so one template fits any table:

- `fields`: columns with a `type` (`date`, `money`, `number`, `percent`, `category`, `text`, `boolean`). Measures also have `aggregate`: `sum` or `average`. Captions: `label`, and optionally `description` and `chartTitle`.
- `layout`: keys of the fields with a role: main `date`, main `measure`, row `currency`, and `dimensions` to group and filter by. Any role can be missing.
- `rows`: one array per row in the order of `fields`, `null` for empty cells.

`data.schema.v1.json` is the strict JSON Schema and `data.example.v1.json` is a valid example. The workflow writes this shape, so a template must not change it.
