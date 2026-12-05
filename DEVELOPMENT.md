# Working in this project

A Node.js + Express API with a SQLite database, and a React + TypeScript frontend. The pricing logic lives in
`shared/` and is used by both. The task is in `README.md`.

## Where things are

```
shared/                 plain TypeScript, no framework: the heart of the app
  design.ts             what a drawn counter is (shape, runs, options); defaults
  geometry.ts           runs -> outline polygon, edges, corners, area
  priceBook.ts          every rate the shop charges, in one place
  pricing.ts            design -> itemised quote (same code in browser and API)
  format.ts             $ and inch formatting (25.5 -> 25½")
  layout.ts             where each sink/cooktop/outlet sits; used by the drawing and the fit checks
  jobs.ts               job statuses (draft, sent, won, lost) and the quote number, e.g. Q-0007
  pricing.test.ts       tests for geometry and pricing
backend/src/
  server.ts             startup: opens data/app.db, adds two sample jobs
  app.ts                the API routes
  db.ts                 SQLite access, migrations, saved price book
  quotePdf.ts           the customer PDF (pdfkit), drawn as vectors
  schema.ts             validates what the browser sends (zod)
  app.test.ts           API tests on an in-memory database
frontend/src/
  api.ts                types and calls to the API
  pages/                one file per screen (landing, jobs, new quote, editor, price book)
  components/           the drawing, stone textures, quote, inputs, header/footer
  useAnimatedNumber.ts  eases the total when the price changes
data/app.db             the database, created on first run
```

The web app runs on port 5173 and the API on 5080. Vite sends `/api` to the API.

## Commands (from the project folder)

| Task | Command |
|---|---|
| Install everything | `npm install` |
| Run API + web app | `npm run dev` |
| Run the tests | `npm test` |
| Type-check and build | `npm run check` |

## API

| Method | Path | |
|---|---|---|
| GET | `/api/jobs` | all jobs, newest first |
| GET | `/api/jobs/:id` | one job |
| POST | `/api/jobs` | `{ customerName, design, status?, notes? }` -> the saved job, priced by the server |
| PUT | `/api/jobs/:id` | same body; replaces the job (a missing `status` or `notes` is left as it was) |
| DELETE | `/api/jobs/:id` | |
| GET | `/api/jobs/:id/quote.pdf` | the customer PDF for a saved job |
| GET | `/api/price-book` | the shop's current rates and details |
| PUT | `/api/price-book` | save new rates; re-prices every saved job |

The server never trusts a price from the browser: it re-prices every save with `shared/pricing.ts` and
refuses drawings that can't be built (400 with `{ errors: [...] }`).

## Changing what gets saved

A job row holds the drawing as one JSON document (`design_json`) plus a few copied columns (`material_id`,
`sq_ft`, `total`) so the list doesn't have to parse every drawing. Adding an option to the design usually
needs no database change: add it to `Design` in `shared/design.ts`, to `designSchema` in
`backend/src/schema.ts`, and to the editor.

The shop's rates live in a second table, `price_book` (one row). It stores only prices and shop details, laid
over the sample rates by id (`applyRates` in `shared/priceBook.ts`), so a saved rate can never rename an option.

For a real column, append a SQL statement to `MIGRATIONS` in `backend/src/db.ts`. The database records how
many migrations it has run (`PRAGMA user_version`) and runs the new ones on the next start. Never edit one
that has already shipped.

To start over, stop the app and delete every file in `data` that starts with `app.db`.
