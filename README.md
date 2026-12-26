# Templates for "Google Sheets → live dashboard"

Website templates for the n8n workflow that turns a Google Sheet into a dashboard on Vercel.

## Choose a template

**[Try all templates live](https://deformator852.github.io/data-to-dashboard-templates/)** with 5,000 synthetic records.

Copy the link and paste it into `templateUrl` in the **Settings** node, then run the workflow. The site keeps its address.

| Template | Good for | Link for `templateUrl` |
|---|---|---|
| [`dashboard`](#dashboard) (default) | An overview at a glance: key numbers, charts, filters and a table. | `https://raw.githubusercontent.com/deformator852/data-to-dashboard-templates/main/releases/dashboard.v1.json` |
| [`report`](#report) | A page to read, print or send as a PDF: the main result in one line, a trend and rankings with shares. | `https://raw.githubusercontent.com/deformator852/data-to-dashboard-templates/main/releases/report.v1.json` |
| [`explorer`](#explorer) | Daily work with many records: search, filters with counts, a large table and a card for every record. | `https://raw.githubusercontent.com/deformator852/data-to-dashboard-templates/main/releases/explorer.v1.json` |

Every template has a light and a dark theme. It follows the visitor's system, and a button switches it. All screenshots show synthetic data.

- **What is new comes first.** `dashboard` and `report` open with the last 30 days compared with the 30 days before, or with 90 days if there are few records. "All dates" is one click away. Small tables and `explorer` open with everything.
- **No false falls.** A month, week or day that is not complete is drawn dashed or pale, with a note.
- **Links keep the filters.** Choose filters, copy the address from the browser and send it: the other person sees the same view.

### dashboard

[Live demo](https://deformator852.github.io/data-to-dashboard-templates/dashboard/)

| Light | Dark |
|---|---|
| ![Dashboard template, light](templates/dashboard/screenshots/large.png) | ![Dashboard template, dark](templates/dashboard/screenshots/large-dark.png) |

It adapts to the sheet: [the same template with 12 projects and 5 columns](templates/dashboard/screenshots/small.png).

### report

[Live demo](https://deformator852.github.io/data-to-dashboard-templates/report/)

| Light | Dark |
|---|---|
| ![Report template, light](templates/report/screenshots/large.png) | ![Report template, dark](templates/report/screenshots/large-dark.png) |

### explorer

[Live demo](https://deformator852.github.io/data-to-dashboard-templates/explorer/)

| Light | Dark |
|---|---|
| ![Explorer template, light](templates/explorer/screenshots/large.png) | ![Explorer template, dark](templates/explorer/screenshots/large-dark.png) |

## Need a private or custom dashboard?

The free version makes a **public** site: anyone with the link can see the published data. Access can be restricted, for example with a password or a login for your team.

I can set that up for you, or adapt the dashboard to your business: your own design, other data sources such as a CRM or a database, extra charts and metrics, or many companies in one workflow.

- LinkedIn: [nikita-kostenko141](https://www.linkedin.com/in/nikita-kostenko141/)
- Telegram: [@ghoilcsd](https://t.me/ghoilcsd)
- Email: [kostneko30@gmail.com](mailto:kostneko30@gmail.com)
- GitHub: [deformator852](https://github.com/deformator852)

## Use your own template

Fork this repository, change a template or add one as described below, and paste the link to your file from `releases/`. The address of the file's page on GitHub works too.

A template is code that Vercel builds in your account, so only use templates you trust.

## Add a template

1. Create `templates/<name>/` (lowercase letters, digits and dashes). It is a standalone Astro project with its own `package.json` and lockfile.
2. Read the data from `src/data/data.json`. The workflow replaces this file with the real data. Its shape is described in [`schema/`](schema).
3. Run `make pack`, add the template to the table above, and put screenshots with synthetic data into `templates/<name>/screenshots/`.
4. Run `make test`, then commit the template together with `releases/`.

Rules for all templates:

- `src/lib/` is the same in every template: calculations, formatting and the theme. Change it in all of them, `make test` compares the copies.
- Light and dark theme: colors are `light-dark()` tokens in `global.css`.
- Do not rely on column names, only on field types and roles. Any role can be missing.
- Every page has `<meta name="robots" content="noindex, nofollow" />`, because the data often belongs to a business. This keeps the site out of search results, but it does not restrict access.
- Plain CSS only: custom properties, Flexbox, Grid, media queries. No Tailwind.
- React only for components that need it. One charting library per template.

A push to `main` also publishes the live demo (`.github/workflows/demo.yml`).

⚠️ The workflow downloads `releases/` on every run, so a push to `main` reaches all users of a template. A breaking change needs a new file name (`.v2.json`), and the old file has to stay.

## Development

You need Node 26 (`.node-version`).

```sh
make install         # TEMPLATE=dashboard by default
make dev             # http://localhost:4321
make demo            # the live demo on http://localhost:4300
make build
make pack            # after any change
make test
```
