# CounterQuote

A web app for countertop shops: **draw a counter, see its price.** Sketch a straight, L-shaped or U-shaped
counter, pick the stone, edge, sinks and extras, and get an itemised quote that updates as you go. Save jobs,
track where each quote stands, and download a customer-ready PDF.

![Home page](screenshots/home.png)

## What it does

- **Draw the counter.** Choose a straight, L or U shape and type in the measurements (fractions like `25 1/2` work).
  Click an edge to mark it as against a wall, click a corner to round it, and drag sinks and cooktops into place.
- **Price it live.** Pick from 8 stones, 5 edge profiles, sinks, a cooktop, outlets, a backsplash and tear-out of old
  counters. The quote lists every line, and estimates slabs and seams.
- **Send a PDF.** One click downloads a quote with the drawing, sizes and price, ready to send to the customer.
- **Manage jobs.** Search jobs, mark each one Draft, Sent, Won or Lost, filter by status, copy a job to start a
  similar one, and keep private notes.
- **Set your own rates.** The price book holds every rate and the shop's details. Changing a rate re-prices every
  saved job.

![Editing an L-shaped counter](screenshots/editor-l-shape.png)

## How it's built

- **Frontend:** React + TypeScript (Vite)
- **API:** Node.js + Express (TypeScript), with a SQLite database
- **Shared pricing:** the browser and the API use the same pricing code, so the price on screen is the price that
  gets saved. The API re-prices every save itself and never trusts a total sent by the browser.

## Run it locally

You need **Node.js 20.19+ or 22.12+**. The database is a SQLite file created on first run, so there is nothing
else to install.

```
npm install
npm run dev
```

Open http://localhost:5173. The API runs on port 5080.

| Task | Command |
|---|---|
| Run the tests | `npm test` |
| Type-check and build | `npm run check` |
| Production build | `npm run build`, then `npm start` (website and API on one port, `PORT` or 5080) |

## Deploy

It runs as a single web service (for example on Render):

- **Build command:** `npm install --include=dev && npm run build`
- **Start command:** `npm start`

Jobs are saved in `data/app.db`. On hosts without a persistent disk, saved jobs reset on each deploy.

`DEVELOPMENT.md` explains the code layout, the API and how to change what gets saved.
