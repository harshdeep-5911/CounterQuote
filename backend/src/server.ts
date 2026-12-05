import express from 'express';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app';
import { openDb, seedIfEmpty } from './db';

const dataFolder = path.resolve(import.meta.dirname, '../../data');
mkdirSync(dataFolder, { recursive: true });

const db = openDb(path.join(dataFolder, 'app.db'));
seedIfEmpty(db);

const app = createApp(db);

// After `npm run build`, serve the website from the same port as the API (one service in production).
// In development Vite serves the website instead, so this folder doesn't exist and nothing changes.
const webFolder = path.resolve(import.meta.dirname, '../../frontend/dist');
const hasWebsite = existsSync(path.join(webFolder, 'index.html'));
if (hasWebsite) {
  app.use(express.static(webFolder));
  // Any other page (/jobs, /jobs/3, ...) is a route in the React app, so send it index.html.
  // Unknown /api paths still get a 404 instead of the web page.
  app.get('/{*page}', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(webFolder, 'index.html'));
  });
}

const port = Number(process.env.PORT ?? 5080);
app.listen(port, () => {
  console.log(hasWebsite ? `App on http://localhost:${port}` : `API on http://localhost:${port}/api/jobs`);
});
