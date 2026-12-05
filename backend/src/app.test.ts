import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { newDesign } from '../../shared/design';
import { createApp } from './app';
import { openDb } from './db';

let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp(openDb(':memory:'));
});

describe('jobs API', () => {
  it('saves a job with its drawing and prices it on the server', async () => {
    const created = await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('L') }).expect(201);
    expect(created.body.total).toBe(2485);

    const read = await request(app).get(`/api/jobs/${created.body.id}`).expect(200);
    expect(read.body.customerName).toBe('Rivera');
    expect(read.body.design.shape).toBe('L');
  });

  it('ignores a total sent by the browser', async () => {
    const res = await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('rect'), total: 1 }).expect(201);
    expect(res.body.total).toBeGreaterThan(1);
  });

  it('updates a job, re-prices it and keeps its created date', async () => {
    const { body: job } = await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('rect') });
    const design = { ...newDesign('rect'), materialId: 'quartzite' };
    const { body: updated } = await request(app).put(`/api/jobs/${job.id}`).send({ customerName: 'Rivera B.', design }).expect(200);
    expect(updated.customerName).toBe('Rivera B.');
    expect(updated.total).toBeGreaterThan(job.total);
    expect(updated.createdAt).toBe(job.createdAt);
  });

  it('rejects a drawing that cannot be built', async () => {
    const design = newDesign('L');
    design.runs[1].length = 10;
    const res = await request(app).post('/api/jobs').send({ customerName: 'Rivera', design }).expect(400);
    expect(res.body.errors[0]).toMatch(/Back must be longer/);
  });

  it('rejects a missing customer name', async () => {
    await request(app).post('/api/jobs').send({ customerName: ' ', design: newDesign('rect') }).expect(400);
  });

  it('returns 404 for a job that does not exist', async () => {
    await request(app).get('/api/jobs/999').expect(404);
    await request(app).put('/api/jobs/999').send({ customerName: 'X', design: newDesign('rect') }).expect(404);
    await request(app).delete('/api/jobs/999').expect(404);
  });

  it('deletes a job', async () => {
    const { body: job } = await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('rect') });
    await request(app).delete(`/api/jobs/${job.id}`).expect(204);
    const list = await request(app).get('/api/jobs');
    expect(list.body).toEqual([]);
  });
});

describe('job status and notes', () => {
  it('starts a new job as a draft with no notes', async () => {
    const { body } = await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('rect') }).expect(201);
    expect(body.status).toBe('draft');
    expect(body.notes).toBe('');
  });

  it('saves a status and notes', async () => {
    const { body: job } = await request(app).post('/api/jobs')
      .send({ customerName: 'Rivera', design: newDesign('rect'), notes: 'Install after the 15th' });
    const { body } = await request(app).put(`/api/jobs/${job.id}`)
      .send({ customerName: 'Rivera', design: newDesign('rect'), status: 'won', notes: 'Paid deposit' }).expect(200);
    expect(body.status).toBe('won');
    expect(body.notes).toBe('Paid deposit');
  });

  it('keeps the status and notes when a save leaves them out', async () => {
    const { body: job } = await request(app).post('/api/jobs')
      .send({ customerName: 'Rivera', design: newDesign('rect'), status: 'sent', notes: 'Call first' });
    const { body } = await request(app).put(`/api/jobs/${job.id}`).send({ customerName: 'Rivera', design: newDesign('rect') }).expect(200);
    expect(body.status).toBe('sent');
    expect(body.notes).toBe('Call first');
  });

  it('rejects an unknown status and over-long notes', async () => {
    await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('rect'), status: 'maybe' }).expect(400);
    await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('rect'), notes: 'x'.repeat(2001) }).expect(400);
  });
});

describe('price book', () => {
  it('starts with the default rates', async () => {
    const res = await request(app).get('/api/price-book').expect(200);
    expect(res.body.minimumJob).toBe(750);
    expect(res.body.updatedAt).toBeNull();
  });

  it('saves new rates and re-prices saved jobs with them', async () => {
    const { body: job } = await request(app).post('/api/jobs').send({ customerName: 'Rivera', design: newDesign('L') });
    const { body: book } = await request(app).get('/api/price-book');
    book.materials.find((m: { id: string }) => m.id === 'granite-1').pricePerSqFt = 60; // was 55
    const saved = await request(app).put('/api/price-book').send(book).expect(200);
    expect(saved.body.updatedAt).not.toBeNull();

    const { body: after } = await request(app).get(`/api/jobs/${job.id}`);
    expect(after.total).toBe(job.total + (34 + 6) * 5); // countertop + backsplash sq ft, $5 more each
  });

  it('rejects negative prices and keeps option names fixed', async () => {
    await request(app).put('/api/price-book').send({ faucetHole: -5 }).expect(400);
    await request(app).put('/api/price-book').send({ materials: [{ id: 'granite-1', pricePerSqFt: 1, name: 'Hacked' }] }).expect(200);
    const { body } = await request(app).get('/api/price-book');
    expect(body.materials[0].name).toBe('Granite, Level 1');
  });
});

describe('quote PDF', () => {
  it('downloads a PDF named after the quote and customer', async () => {
    const { body: job } = await request(app).post('/api/jobs').send({ customerName: "Rivera's Kitchen", design: newDesign('U') });
    const res = await request(app).get(`/api/jobs/${job.id}/quote.pdf`).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toContain('Q-0001-Rivera-s-Kitchen.pdf');
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('returns 404 for a missing job', async () => {
    await request(app).get('/api/jobs/999/quote.pdf').expect(404);
  });
});
