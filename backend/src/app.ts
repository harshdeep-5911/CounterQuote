import express, { type Request, type Response } from 'express';
import { priceDesign } from '../../shared/pricing';
import { createJob, deleteJob, getJob, getPriceBook, listJobs, savePriceBook, updateJob, type Db } from './db';
import { quoteNumber } from '../../shared/jobs';
import { buildQuotePdf } from './quotePdf';
import { jobSchema, rateChangesSchema } from './schema';

export function createApp(db: Db) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  /** Parse and check a job body. Sends a 400 and returns null when it's not valid. */
  function readJob(req: Request, res: Response) {
    const parsed = jobSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`) });
      return null;
    }
    const quote = priceDesign(parsed.data.design);
    if (quote.errors.length) {
      res.status(400).json({ errors: quote.errors });
      return null;
    }
    return parsed.data;
  }

  const idOf = (req: Request) => Number(req.params.id);

  app.get('/api/price-book', (_req, res) => {
    const { book, updatedAt } = getPriceBook(db);
    res.json({ ...book, updatedAt });
  });

  app.put('/api/price-book', (req, res) => {
    const parsed = rateChangesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`) });
      return;
    }
    const { book, updatedAt } = savePriceBook(db, parsed.data);
    res.json({ ...book, updatedAt });
  });

  // The customer-ready PDF, built from the saved job and the shop's current rates.
  app.get('/api/jobs/:id/quote.pdf', (req, res) => {
    const job = getJob(db, idOf(req));
    if (!job) {
      res.status(404).json({ errors: ['Job not found.'] });
      return;
    }
    const safeName = job.customerName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'customer';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${quoteNumber(job.id)}-${safeName}.pdf"`);
    buildQuotePdf(job, getPriceBook(db).book).pipe(res);
  });

  app.get('/api/jobs', (_req, res) => {
    res.json(listJobs(db));
  });

  app.get('/api/jobs/:id', (req, res) => {
    const job = getJob(db, idOf(req));
    if (!job) res.status(404).json({ errors: ['Job not found.'] });
    else res.json(job);
  });

  app.post('/api/jobs', (req, res) => {
    const body = readJob(req, res);
    if (body) res.status(201).json(createJob(db, body.customerName, body.design, body));
  });

  app.put('/api/jobs/:id', (req, res) => {
    const body = readJob(req, res);
    if (!body) return;
    const job = updateJob(db, idOf(req), body.customerName, body.design, body);
    if (!job) res.status(404).json({ errors: ['Job not found.'] });
    else res.json(job);
  });

  app.delete('/api/jobs/:id', (req, res) => {
    if (deleteJob(db, idOf(req))) res.status(204).end();
    else res.status(404).json({ errors: ['Job not found.'] });
  });

  return app;
}
