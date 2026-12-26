# Template: explorer

A working screen for finding records. Filters show how many records each value has, and several values of one list can be chosen together. The figures above the table switch the chart, and a click on a row opens the whole record. The font is Fira Sans Condensed. Charts use Chart.js. Sample data is in `src/data/data.json`.

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # → dist/
```

Requires Node 26, pinned in `.node-version` at the repo root. The data contract is in `../../schema/`.

| File | Purpose |
|---|---|
| `src/lib/` | Shared by all templates: data model, calculations, formatting, link, theme |
| `src/scripts/explorer.ts` | Builds the page, filters, table and record |
| `src/scripts/chart.ts` | The columns over time |
