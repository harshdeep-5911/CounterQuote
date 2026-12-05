# Draw a counter, quote a counter

Build a tool a countertop shop could use to **draw a counter and see its price**.

**We're not expecting a finished product. Please don't spend more than a few hours on this.** We want to see your reasoning, research, attention to detail and UI/UX skills. A few things done well beat everything done roughly.

**At a minimum:**
- Draw a rectangle, an L and a U
- Include things that affect the price, such as material, edges, corners and sinks
- Show a price, based on what you learn about how shops charge

**Optional, if you want to go further:**
- Angles (including legs that don't meet at 90°) and bumpouts
- Freehand shapes, or shapes with more than three legs

How it looks, how it works and what else you add are your choice. The starter app saves jobs; change anything in it.

**Use any AI tools you like.** We know AI can build a version of this by itself. We're interested in what you bring: what you looked into, what you decided and what you noticed. If we move forward, we'll ask you to walk us through it.

## Run it

> **Changed from the starter:** the .NET API was replaced with a Node.js + Express API (TypeScript), so the
> whole project is one language and the pricing code is shared by the browser and the server.

You need **Node.js 20.19+ or 22.12+** (https://nodejs.org). Nothing else: the database is a SQLite file
created on first run. From the project folder:

```
npm install
npm run dev
```

Then open http://localhost:5173. The API runs on port 5080. `npm test` runs the tests.

Stuck on setup, or have a question? Reply to our email and we'll answer within a day.

## Changing what gets saved

Jobs save to a SQLite database (`data/app.db`) that is created on first run. A job stores its whole drawing as
one JSON document plus a few columns for listing. `DEVELOPMENT.md` has the details.
