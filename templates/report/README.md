# Template: report

A page to read from top to bottom, print or save as a PDF. The main result is one line, followed by the trend, rankings with shares, all figures and the records. Printing always uses the light theme. Tables with more than 8 columns are left out on paper. The font is Literata. Charts use Chart.js. Sample data is in `src/data/data.json`.

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # → dist/
```

Requires Node 26, pinned in `.node-version` at the repo root. The data contract is in `../../schema/`.

| File | Purpose |
|---|---|
| `src/lib/` | Shared by all templates: data model, calculations, formatting, link, theme |
| `src/scripts/report.ts` | Builds the page, reacts to the controls, prepares printing |
| `src/scripts/chart.ts` | The line chart |
