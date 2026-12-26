# Template: dashboard

The default template: key numbers, charts, filters and a table, chosen by the types of the columns.
Charts use Chart.js. Sample data is in `src/data/data.json`.

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # → dist/
```

Requires Node 26, pinned in `.node-version` at the repo root.
Restrictions: plain CSS only (no Tailwind), React only where it is really needed, one charting library.
The data contract is in `../../schema/`.

| File | Purpose |
|---|---|
| `src/lib/data.ts` | Types, and the model built from field types |
| `src/lib/analyze.ts` | All calculations: filters, totals, time steps, groups, sorting |
| `src/lib/format.ts` | Numbers, money, dates |
| `src/lib/link.ts` | Filters in the address of the page |
| `src/lib/theme.ts` | Light and dark theme |
| `src/scripts/dashboard.ts` | Builds the page, reacts to filters |
| `src/scripts/charts.ts` | Chart.js setup |
