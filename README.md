# Templates for "Google Sheets → live dashboard"

Website templates for the n8n workflow that turns a Google Sheet into a dashboard on Vercel.

## Choose a template

Copy the link and paste it into `templateUrl` in the **Settings** node, then run the workflow. The site keeps its address.

| Template | What it is | Link for `templateUrl` |
|---|---|---|
| [`dashboard`](templates/dashboard) | The default. Key numbers, charts, filters and a searchable table. | `https://raw.githubusercontent.com/deformator852/data-to-dashboard-templates/main/releases/dashboard.v1.json` |

### dashboard

The same template with 5,000 orders and with 12 projects. All data is synthetic.

| 27 columns, three currencies | 5 columns |
|---|---|
| ![Dashboard of a large orders table](templates/dashboard/screenshots/large.png) | ![Dashboard of a small projects table](templates/dashboard/screenshots/small.png) |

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

- Do not rely on column names, only on field types and roles. Any role can be missing.
- Every page has `<meta name="robots" content="noindex, nofollow" />`, because the data often belongs to a business. This keeps the site out of search results, but it does not restrict access.
- Plain CSS only: custom properties, Flexbox, Grid, media queries. No Tailwind.
- React only for components that need it. One charting library per template.

⚠️ The workflow downloads `releases/` on every run, so a push to `main` reaches all users of a template. A breaking change needs a new file name (`.v2.json`), and the old file has to stay.

## Development

You need Node 26 (`.node-version`).

```sh
make install         # TEMPLATE=dashboard by default
make dev             # http://localhost:4321
make build
make pack            # after any change
make test
```
