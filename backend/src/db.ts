import Database from 'better-sqlite3';
import { newDesign, type Design } from '../../shared/design';
import type { JobStatus } from '../../shared/jobs';
import { PRICE_BOOK, applyRates, type PriceBook, type RateChanges } from '../../shared/priceBook';
import { priceDesign } from '../../shared/pricing';

export type Db = Database.Database;

// Schema changes, in order. The database remembers how many it has run
// (PRAGMA user_version), so adding a change = appending a string here.
const MIGRATIONS = [
  `CREATE TABLE jobs (
     id            INTEGER PRIMARY KEY AUTOINCREMENT,
     customer_name TEXT    NOT NULL,
     design_json   TEXT    NOT NULL,  -- the whole drawing + options, as one document
     material_id   TEXT    NOT NULL,  -- copied out of the design so lists can show it
     sq_ft         REAL    NOT NULL,
     total         REAL    NOT NULL,  -- price at the time of saving
     created_at    TEXT    NOT NULL,
     updated_at    TEXT    NOT NULL
   )`,
  // The shop's own rates and details. One row; only what differs from the defaults is stored.
  `CREATE TABLE price_book (
     id          INTEGER PRIMARY KEY CHECK (id = 1),
     rates_json  TEXT    NOT NULL,
     updated_at  TEXT    NOT NULL
   )`,
  // Where each quote stands (draft, sent, won, lost) and the shop's own notes on the job.
  `ALTER TABLE jobs ADD COLUMN status TEXT NOT NULL DEFAULT 'draft'`,
  `ALTER TABLE jobs ADD COLUMN notes TEXT NOT NULL DEFAULT ''`,
];

export function openDb(file: string): Db {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  migrate(db);
  return db;
}

function migrate(db: Db) {
  const done = db.pragma('user_version', { simple: true }) as number;
  MIGRATIONS.slice(done).forEach((sql, i) => {
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${done + i + 1}`);
    })();
  });
}

/** The parts of a job besides its drawing. Missing on update = leave as it is. */
export interface JobExtras {
  status?: JobStatus;
  notes?: string;
}

export interface Job {
  id: number;
  customerName: string;
  design: Design;
  status: JobStatus;
  notes: string;
  sqFt: number;
  total: number;
  createdAt: string;
  updatedAt: string;
}

interface JobRow {
  id: number;
  customer_name: string;
  design_json: string;
  status: JobStatus;
  notes: string;
  sq_ft: number;
  total: number;
  created_at: string;
  updated_at: string;
}

const toJob = (row: JobRow): Job => ({
  id: row.id,
  customerName: row.customer_name,
  design: JSON.parse(row.design_json),
  status: row.status,
  notes: row.notes,
  sqFt: row.sq_ft,
  total: row.total,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export function listJobs(db: Db): Job[] {
  return (db.prepare('SELECT * FROM jobs ORDER BY updated_at DESC, id DESC').all() as JobRow[]).map(toJob);
}

export function getJob(db: Db, id: number): Job | undefined {
  const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as JobRow | undefined;
  return row && toJob(row);
}

export interface StoredPriceBook {
  book: PriceBook;
  updatedAt: string | null;
}

/** The shop's current rates: the defaults with any saved changes laid over them. */
export function getPriceBook(db: Db): StoredPriceBook {
  const row = db.prepare('SELECT rates_json, updated_at FROM price_book WHERE id = 1').get() as
    | { rates_json: string; updated_at: string }
    | undefined;
  if (!row) return { book: PRICE_BOOK, updatedAt: null };
  return { book: applyRates(PRICE_BOOK, JSON.parse(row.rates_json)), updatedAt: row.updated_at };
}

/**
 * Saves new rates and re-prices every saved job with them, in one transaction,
 * so the jobs list never shows prices from two different rate sheets.
 */
export function savePriceBook(db: Db, changes: RateChanges): StoredPriceBook {
  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare(`INSERT INTO price_book (id, rates_json, updated_at) VALUES (1, ?, ?)
                ON CONFLICT(id) DO UPDATE SET rates_json = excluded.rates_json, updated_at = excluded.updated_at`)
      .run(JSON.stringify(changes), now);
    const book = getPriceBook(db).book;
    const update = db.prepare('UPDATE jobs SET total = ? WHERE id = ?');
    for (const job of listJobs(db)) update.run(priceDesign(job.design, book).total, job.id);
  })();
  return getPriceBook(db);
}

/** The server prices every save itself, with the shop's current rates; it never trusts a total from the browser. */
function priced(db: Db, design: Design) {
  const quote = priceDesign(design, getPriceBook(db).book);
  return { quote, sqFt: Math.round(quote.stats.countertopSqFt * 100) / 100 };
}

export function createJob(db: Db, customerName: string, design: Design, extras: JobExtras = {}): Job {
  const { quote, sqFt } = priced(db, design);
  const now = new Date().toISOString();
  const result = db
    .prepare(`INSERT INTO jobs (customer_name, design_json, status, notes, material_id, sq_ft, total, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(customerName, JSON.stringify(design), extras.status ?? 'draft', extras.notes ?? '', design.materialId, sqFt, quote.total, now, now);
  return getJob(db, Number(result.lastInsertRowid))!;
}

export function updateJob(db: Db, id: number, customerName: string, design: Design, extras: JobExtras = {}): Job | undefined {
  const { quote, sqFt } = priced(db, design);
  const result = db
    .prepare(`UPDATE jobs SET customer_name = ?, design_json = ?, status = COALESCE(?, status), notes = COALESCE(?, notes),
                material_id = ?, sq_ft = ?, total = ?, updated_at = ?
              WHERE id = ?`)
    .run(customerName, JSON.stringify(design), extras.status ?? null, extras.notes ?? null, design.materialId, sqFt, quote.total, new Date().toISOString(), id);
  return result.changes ? getJob(db, id) : undefined;
}

export function deleteJob(db: Db, id: number): boolean {
  return db.prepare('DELETE FROM jobs WHERE id = ?').run(id).changes > 0;
}

export function seedIfEmpty(db: Db) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number };
  if (n) return;

  const kitchen = newDesign('L');
  kitchen.materialId = 'quartz-2';
  kitchen.edgeProfile = 'bevel';
  kitchen.cutouts.push({ id: 'cooktop', kind: 'cooktop', run: 0, faucetHoles: 0 });
  createJob(db, 'Sample: Rivera kitchen', kitchen);

  const vanity = newDesign('rect');
  vanity.runs = [{ length: 49, depth: 22 }];
  vanity.walls = [true, true, false, true]; // in an alcove: walls on three sides
  vanity.cutouts = [{ id: 'vanity', kind: 'vanity', run: 0, faucetHoles: 3 }];
  vanity.materialId = 'marble';
  createJob(db, 'Sample: Chen bathroom vanity', vanity);
}
