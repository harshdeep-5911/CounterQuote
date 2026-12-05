import PDFDocument from 'pdfkit';
import { RUN_LABELS, SHAPE_NAMES, type Design } from '../../shared/design';
import { buildGeometry, type Geometry, type Point } from '../../shared/geometry';
import { layoutCutouts } from '../../shared/layout';
import { findEdge, findMaterial, type PriceBook } from '../../shared/priceBook';
import { priceDesign, type Quote } from '../../shared/pricing';
import { quoteNumber } from '../../shared/jobs';
import type { Job } from './db';

// The customer-facing quote: page 1 shows what they're getting (drawing, choices,
// total), page 2 shows how the price is made up and what happens next.
// Everything is drawn as vectors, so it prints sharply at any size.

const C = {
  ink: '#0f172a',
  text: '#334155',
  muted: '#64748b',
  line: '#e2e0db',
  soft: '#f6f5f2',
  accent: '#0f766e',
  accentSoft: '#e6f4f1',
  edge: '#ea7a1e',
  wall: '#cfd5dd',
};
const PAGE = { w: 612, h: 792, margin: 48 };
const CONTENT_W = PAGE.w - 2 * PAGE.margin;
const CORNER_RADIUS = 3;

/** The built-in PDF fonts can't draw ⅛-style fractions, so spell them out. */
function inches(n: number): string {
  const eighths = Math.round(n * 8);
  const whole = Math.floor(eighths / 8);
  const rest = eighths % 8;
  const frac = ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'][rest];
  return `${whole || !rest ? whole : ''}${rest ? `${whole ? ' ' : ''}${frac}` : ''}"`;
}
const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
const date = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

export function buildQuotePdf(job: Job, book: PriceBook): PDFKit.PDFDocument {
  const quote = priceDesign(job.design, book);
  const geometry = buildGeometry(job.design);
  const issued = new Date(job.updatedAt);
  const validUntil = new Date(issued.getTime() + book.shop.quoteValidDays * 86_400_000);

  const doc = new PDFDocument({
    size: 'LETTER',
    margins: { top: PAGE.margin, bottom: 24, left: PAGE.margin, right: PAGE.margin },
    bufferPages: true,
    info: { Title: `Quote ${quoteNumber(job.id)} for ${job.customerName}`, Author: book.shop.name },
  });

  // ---------- Page 1: what you're getting ----------
  header(doc, book, job, issued, validUntil);
  customerBlock(doc, job, quote, 132);
  sectionTitle(doc, 'Your countertop, seen from above', 222);
  drawCounter(doc, job.design, geometry, { x: PAGE.margin, y: 240, w: CONTENT_W, h: 270 });
  legend(doc, 516);
  sectionTitle(doc, "What's included", 548);
  specs(doc, job.design, quote, book, 566);

  // ---------- Page 2: the price, and next steps ----------
  doc.addPage();
  header(doc, book, job, issued, validUntil);
  sectionTitle(doc, 'Price breakdown', 132);
  const afterTable = priceTable(doc, quote, 150);
  sectionTitle(doc, 'Good to know', afterTable + 26);
  const afterNotes = notes(doc, job.design, book, validUntil, afterTable + 44);
  signature(doc, Math.max(afterNotes + 24, 640));

  // Footer on every page.
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    footer(doc, book, job, i + 1, range.count);
  }
  doc.end();
  return doc;
}

function logo(doc: PDFKit.PDFDocument, x: number, y: number, size: number) {
  const s = size / 32;
  doc.save();
  doc.roundedRect(x, y, size, size, 8 * s).fill(C.accent);
  doc.path(`M ${x + 8 * s} ${y + 9 * s} H ${x + 24 * s} V ${y + 14 * s} H ${x + 13 * s} V ${y + 23 * s} H ${x + 8 * s} Z`).fill('#ecfdf5');
  doc.moveTo(x + 13 * s, y + 14 * s).lineTo(x + 24 * s, y + 14 * s).moveTo(x + 13 * s, y + 14 * s).lineTo(x + 13 * s, y + 23 * s)
    .lineWidth(2 * s).lineCap('round').stroke('#fb923c');
  doc.restore();
}

function header(doc: PDFKit.PDFDocument, book: PriceBook, job: Job, issued: Date, validUntil: Date) {
  const top = PAGE.margin;
  logo(doc, PAGE.margin, top, 38);
  doc.font('Helvetica-Bold').fontSize(16).fillColor(C.ink).text(book.shop.name, PAGE.margin + 50, top + 2, { width: 300 });
  doc.font('Helvetica').fontSize(8.5).fillColor(C.muted)
    .text([book.shop.address, [book.shop.phone, book.shop.email].filter(Boolean).join('  ·  ')].filter(Boolean).join('\n'), PAGE.margin + 50, top + 21, { width: 300, lineGap: 1 });

  const right = PAGE.w - PAGE.margin;
  doc.font('Helvetica-Bold').fontSize(22).fillColor(C.accent).text('QUOTE', right - 200, top - 2, { width: 200, align: 'right', characterSpacing: 2 });
  doc.font('Helvetica').fontSize(8.5).fillColor(C.muted)
    .text(`${quoteNumber(job.id)}\nIssued ${date(issued)}\nValid until ${date(validUntil)}`, right - 200, top + 24, { width: 200, align: 'right', lineGap: 1 });

  doc.moveTo(PAGE.margin, top + 66).lineTo(right, top + 66).lineWidth(1).stroke(C.line);
}

function customerBlock(doc: PDFKit.PDFDocument, job: Job, quote: Quote, y: number) {
  doc.roundedRect(PAGE.margin, y, CONTENT_W, 74, 10).fill(C.soft);
  doc.font('Helvetica').fontSize(8).fillColor(C.muted).text('PREPARED FOR', PAGE.margin + 18, y + 16, { characterSpacing: 1 });
  doc.font('Helvetica-Bold').fontSize(17).fillColor(C.ink).text(job.customerName, PAGE.margin + 18, y + 30, { width: 300, ellipsis: true, height: 22 });
  doc.font('Helvetica').fontSize(9).fillColor(C.text)
    .text(`${SHAPE_NAMES[job.design.shape]} countertop  ·  ${quote.stats.countertopSqFt.toFixed(1)} sq ft`, PAGE.margin + 18, y + 52);

  // The number they care about, on page 1.
  const boxW = 180;
  const bx = PAGE.w - PAGE.margin - boxW - 12;
  doc.roundedRect(bx, y + 12, boxW, 50, 8).fill(C.accent);
  doc.font('Helvetica').fontSize(8).fillColor('#ccfbf1').text('YOUR PRICE, INSTALLED', bx, y + 20, { width: boxW, align: 'center', characterSpacing: 1 });
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#ffffff').text(money(quote.total), bx, y + 33, { width: boxW, align: 'center' });
}

function sectionTitle(doc: PDFKit.PDFDocument, title: string, y: number) {
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.accent).text(title.toUpperCase(), PAGE.margin, y, { characterSpacing: 1 });
}

function drawCounter(doc: PDFKit.PDFDocument, design: Design, geometry: Geometry, box: { x: number; y: number; w: number; h: number }) {
  doc.roundedRect(box.x, box.y, box.w, box.h, 10).lineWidth(1).stroke(C.line);
  if (geometry.errors.length) {
    doc.font('Helvetica').fontSize(10).fillColor(C.muted).text('Drawing unavailable: check the measurements.', box.x, box.y + box.h / 2, { width: box.w, align: 'center' });
    return;
  }
  const xs = geometry.points.map((p) => p.x);
  const ys = geometry.points.map((p) => p.y);
  const W = Math.max(...xs);
  const H = Math.max(...ys);
  const pad = 42;
  const s = Math.min((box.w - 2 * pad) / W, (box.h - 2 * pad) / H);
  const ox = box.x + (box.w - W * s) / 2;
  const oy = box.y + (box.h - H * s) / 2;
  const P = (p: Point) => ({ x: ox + p.x * s, y: oy + p.y * s });
  const material = findMaterial(design.materialId);
  const n = geometry.points.length;
  const unit = (v: Point) => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };
  const outward = (a: Point, b: Point) => { const d = unit({ x: b.x - a.x, y: b.y - a.y }); return { x: d.y, y: -d.x }; };

  // Walls (grey bands) and backsplash (a thin strip of stone against them).
  for (const e of geometry.edges.filter((e) => e.isWall)) {
    const a = P(e.a), b = P(e.b), o = outward(e.a, e.b);
    doc.polygon([a.x, a.y], [b.x, b.y], [b.x + o.x * 6, b.y + o.y * 6], [a.x + o.x * 6, a.y + o.y * 6]).fill(C.wall);
    if (design.backsplashHeight > 0) {
      doc.polygon([a.x, a.y], [b.x, b.y], [b.x + o.x * 2.5, b.y + o.y * 2.5], [a.x + o.x * 2.5, a.y + o.y * 2.5])
        .fillAndStroke(material?.swatch.base ?? '#e5e7eb', '#475569');
    }
  }

  // The counter itself, with rounded corners where chosen.
  const r = CORNER_RADIUS * s;
  geometry.points.forEach((pt, i) => {
    const p = P(pt);
    const corner = geometry.corners[i];
    if (!corner.rounded) { if (i === 0) doc.moveTo(p.x, p.y); else doc.lineTo(p.x, p.y); return; }
    const before = unit({ x: geometry.points[(i - 1 + n) % n].x - pt.x, y: geometry.points[(i - 1 + n) % n].y - pt.y });
    const after = unit({ x: geometry.points[(i + 1) % n].x - pt.x, y: geometry.points[(i + 1) % n].y - pt.y });
    const start = { x: p.x + before.x * r, y: p.y + before.y * r };
    if (i === 0) doc.moveTo(start.x, start.y); else doc.lineTo(start.x, start.y);
    doc.quadraticCurveTo(p.x, p.y, p.x + after.x * r, p.y + after.y * r);
  });
  doc.closePath().lineWidth(0.8).fillAndStroke(material?.swatch.base ?? '#e5e7eb', '#334155');

  // Likely seams where side runs meet the back.
  if (design.shape !== 'rect') {
    for (const reg of geometry.regions.filter((g) => g.vertical)) {
      const a = P({ x: reg.x, y: reg.y }), b = P({ x: reg.x + reg.w, y: reg.y });
      doc.moveTo(a.x, a.y).lineTo(b.x, b.y).dash(3, { space: 2 }).lineWidth(0.6).stroke('#475569').undash();
    }
  }

  // Sinks, cooktops, outlets.
  for (const pc of layoutCutouts(design, geometry)) {
    const a = P({ x: pc.x, y: pc.y });
    const w = pc.w * s, h = pc.h * s;
    const kind = pc.cutout.kind;
    if (kind === 'cooktop') {
      doc.roundedRect(a.x, a.y, w, h, 2).fill('#1e293b');
      for (const [fx, fy] of [[0.28, 0.3], [0.72, 0.3], [0.28, 0.7], [0.72, 0.7]]) {
        doc.circle(a.x + w * fx, a.y + h * fy, Math.min(w, h) * 0.17).lineWidth(0.6).stroke('#94a3b8');
      }
    } else if (kind === 'outlet') {
      doc.roundedRect(a.x, a.y, w, h, 1.5).fillAndStroke('#f1f5f9', '#334155');
      doc.circle(a.x + w / 2, a.y + h / 2, Math.min(w, h) * 0.25).fill('#64748b');
    } else {
      if (kind === 'vanity') doc.ellipse(a.x + w / 2, a.y + h / 2, w / 2, h / 2).lineWidth(0.8).fillAndStroke('#e2e8f0', '#334155');
      else if (kind === 'dropin') doc.roundedRect(a.x - 1.4 * s, a.y - 1.4 * s, w + 2.8 * s, h + 2.8 * s, 4).lineWidth(0.8).fillAndStroke('#f8fafc', '#334155');
      else doc.roundedRect(a.x, a.y, w, h, kind === 'farmhouse' ? 2 : 4).lineWidth(0.8).fillAndStroke('#e2e8f0', '#334155');
      if (kind === 'dropin') doc.roundedRect(a.x + 1.5 * s, a.y + 1.5 * s, w - 3 * s, h - 3 * s, 3).fill('#e2e8f0');
      doc.circle(a.x + w / 2, a.y + h / 2, 1.4).fill('#64748b');
      // Faucet holes, between the sink and the wall.
      for (let i = 0; i < pc.cutout.faucetHoles; i++) {
        const spread = (i - (pc.cutout.faucetHoles - 1) / 2) * 3.2 * s;
        const side = pc.region.wallSide;
        const hx = side === 'top' ? a.x + w / 2 + spread : side === 'left' ? a.x - 2.4 * s : a.x + w + 2.4 * s;
        const hy = side === 'top' ? a.y - 2.4 * s : a.y + h / 2 + spread;
        doc.circle(hx, hy, Math.max(1.2, 0.75 * s)).lineWidth(0.5).fillAndStroke('#ffffff', '#334155');
      }
    }
  }

  // Finished (exposed) edges in orange.
  for (const e of geometry.edges.filter((e) => !e.isWall)) {
    const a = P(e.a), b = P(e.b);
    doc.moveTo(a.x, a.y).lineTo(b.x, b.y).lineWidth(2).lineCap('round').stroke(C.edge);
  }

  // Dimensions and run names.
  doc.font('Helvetica-Bold').fontSize(8.5);
  for (const e of geometry.edges) {
    const a = P(e.a), b = P(e.b), o = outward(e.a, e.b);
    const off = e.isWall ? 20 : 18;
    const mx = (a.x + b.x) / 2 + o.x * off, my = (a.y + b.y) / 2 + o.y * off;
    doc.fillColor(e.isWall ? C.muted : C.ink).text(inches(e.length), mx - 30, my - 4, { width: 60, align: 'center' });
  }
  doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#94a3b8');
  for (const reg of geometry.regions) {
    const p = P({ x: reg.vertical ? reg.x + reg.w / 2 : reg.x + 3, y: reg.y + reg.h - 5 });
    doc.text(RUN_LABELS[design.shape][reg.run].toUpperCase(), reg.vertical ? p.x - 30 : p.x, p.y - 3, { width: 60, align: reg.vertical ? 'center' : 'left', characterSpacing: 1 });
  }
  doc.font('Helvetica-Bold').fontSize(7).fillColor(C.edge);
  for (const c of geometry.corners.filter((c) => c.rounded)) {
    const before = unit({ x: geometry.points[(c.index - 1 + n) % n].x - c.p.x, y: geometry.points[(c.index - 1 + n) % n].y - c.p.y });
    const after = unit({ x: geometry.points[(c.index + 1) % n].x - c.p.x, y: geometry.points[(c.index + 1) % n].y - c.p.y });
    const out = unit({ x: -(before.x + after.x), y: -(before.y + after.y) });
    const p = P(c.p);
    doc.text(`R ${inches(CORNER_RADIUS)}`, p.x + out.x * 14 - 20, p.y + out.y * 14 - 3, { width: 40, align: 'center' });
  }
}

function legend(doc: PDFKit.PDFDocument, y: number) {
  const items: [string, () => void][] = [
    ['Wall', () => doc.rect(0, 0, 14, 5).fill(C.wall)],
    ['Finished (exposed) edge', () => doc.moveTo(0, 2.5).lineTo(14, 2.5).lineWidth(2).stroke(C.edge)],
    ['Likely seam', () => doc.moveTo(0, 2.5).lineTo(14, 2.5).dash(3, { space: 2 }).lineWidth(0.8).stroke('#475569').undash()],
  ];
  let x = PAGE.margin;
  doc.font('Helvetica').fontSize(7.5);
  for (const [label, draw] of items) {
    doc.save().translate(x, y + 2); draw(); doc.restore();
    doc.fillColor(C.muted).text(label, x + 19, y, { lineBreak: false });
    x += 19 + doc.widthOfString(label) + 18;
  }
  doc.fillColor(C.muted).text('Sizes in inches. Not a shop drawing: final sizes are confirmed on site.', x, y, { lineBreak: false });
}

function specs(doc: PDFKit.PDFDocument, design: Design, quote: Quote, book: PriceBook, y: number) {
  const labels = RUN_LABELS[design.shape];
  const material = findMaterial(design.materialId, book);
  const edge = findEdge(design.edgeProfile, book);
  const rounded = buildGeometry(design).corners.filter((c) => c.rounded).length;
  const cutoutList = design.cutouts.length
    ? design.cutouts.map((c) => {
        const t = book.cutouts.find((k) => k.kind === c.kind);
        const holes = t?.takesFaucetHoles && c.faucetHoles ? ` (${c.faucetHoles} faucet hole${c.faucetHoles === 1 ? '' : 's'})` : '';
        return `${t?.name ?? c.kind}${holes}, ${labels[c.run].toLowerCase()} run`;
      }).join('\n')
    : 'None';

  const rows: [string, string][] = [
    ['Stone', `${material?.name ?? design.materialId}${material?.note ? ` (${material.note.toLowerCase()})` : ''}`],
    ['Sizes', design.runs.map((r, i) => `${labels[i]}: ${inches(r.length)} long, ${inches(r.depth)} deep`).join('\n')],
    ['Area', `${quote.stats.countertopSqFt.toFixed(1)} sq ft of countertop${quote.stats.backsplashSqFt > 0 ? ` + ${quote.stats.backsplashSqFt.toFixed(1)} sq ft of backsplash` : ''}`],
    ['Edge', `${edge?.name ?? design.edgeProfile} on ${quote.stats.finishedEdgeFt.toFixed(1)} ft of exposed edge`],
    ['Backsplash', design.backsplashHeight > 0 && quote.stats.wallEdgeFt > 0 ? `${inches(design.backsplashHeight)} high along ${quote.stats.wallEdgeFt.toFixed(1)} ft of wall` : 'None'],
    ['Corners', rounded ? `${rounded} rounded (${inches(CORNER_RADIUS)} radius), the rest square` : 'Square'],
    ['Cutouts', cutoutList],
    ['Old counters', design.tearOut ? 'Removed and hauled away' : 'Not included'],
  ];

  const colW = (CONTENT_W - 20) / 2;
  const half = Math.ceil(rows.length / 2);
  [rows.slice(0, half), rows.slice(half)].forEach((col, ci) => {
    let cy = y;
    const x = PAGE.margin + ci * (colW + 20);
    for (const [k, v] of col) {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted).text(k.toUpperCase(), x, cy, { width: 80, characterSpacing: 0.5 });
      doc.font('Helvetica').fontSize(9).fillColor(C.ink);
      const hgt = doc.heightOfString(v, { width: colW - 84 });
      doc.text(v, x + 84, cy - 1, { width: colW - 84 });
      cy += Math.max(hgt, 10) + 9;
    }
  });
}

function priceTable(doc: PDFKit.PDFDocument, quote: Quote, y: number): number {
  const x = PAGE.margin;
  const amountX = PAGE.w - PAGE.margin - 120;
  doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted);
  doc.text('ITEM', x, y, { characterSpacing: 0.5 });
  doc.text('HOW IT IS WORKED OUT', x + 230, y, { characterSpacing: 0.5 });
  doc.text('AMOUNT', amountX, y, { width: 120, align: 'right', characterSpacing: 0.5 });
  let cy = y + 16;
  doc.moveTo(x, cy).lineTo(x + CONTENT_W, cy).lineWidth(0.8).stroke(C.line);

  quote.lines.forEach((line, i) => {
    cy += 9;
    if (i % 2 === 0) doc.rect(x, cy - 6, CONTENT_W, 24).fill('#fbfaf8');
    doc.font('Helvetica').fontSize(10).fillColor(line.key === 'minimum' ? C.edge : C.ink).text(line.label, x + 8, cy, { width: 215, ellipsis: true, height: 13 });
    doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(line.detail, x + 230, cy + 1, { width: 160 });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(C.ink).text(line.amount === 0 ? 'Included' : money(line.amount), amountX, cy, { width: 112, align: 'right' });
    cy += 15;
  });

  cy += 12;
  doc.roundedRect(x, cy, CONTENT_W, 44, 8).fill(C.accentSoft);
  doc.font('Helvetica-Bold').fontSize(13).fillColor(C.ink).text('Total, installed', x + 16, cy + 15);
  doc.font('Helvetica-Bold').fontSize(20).fillColor(C.accent).text(money(quote.total), amountX - 40, cy + 11, { width: 152, align: 'right' });
  doc.font('Helvetica').fontSize(8).fillColor(C.muted).text('Sales tax not included', x + 16, cy + 30);
  return cy + 44;
}

function notes(doc: PDFKit.PDFDocument, design: Design, book: PriceBook, validUntil: Date, y: number): number {
  const material = findMaterial(design.materialId, book);
  const natural = material && material.family !== 'Quartz';
  const items = [
    'The price includes templating (precise measuring on site), fabrication and installation.',
    'Sizes on this quote are from the first measure. We confirm them at templating; if they change, we update the price before any stone is cut.',
    ...(natural ? ['Natural stone varies from slab to slab. You are welcome to see and approve your slab before cutting.'] : []),
    'Plumbing, electrical and appliance hook-ups are not included.',
    `This quote is valid until ${date(validUntil)}.`,
  ];
  let cy = y;
  doc.font('Helvetica').fontSize(9.5).fillColor(C.text);
  for (const item of items) {
    doc.circle(PAGE.margin + 4, cy + 5, 2).fill(C.accent);
    doc.fillColor(C.text).text(item, PAGE.margin + 14, cy, { width: CONTENT_W - 14 });
    cy = doc.y + 6;
  }
  return cy;
}

function signature(doc: PDFKit.PDFDocument, y: number) {
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.accent).text('ACCEPTANCE', PAGE.margin, y, { characterSpacing: 1 });
  doc.font('Helvetica').fontSize(9).fillColor(C.text).text('To go ahead, sign below and return this quote, or reply to the email it came with.', PAGE.margin, y + 16);
  const lineY = y + 62;
  const w = (CONTENT_W - 30) / 2;
  for (const [i, label] of ['Customer signature', 'Date'].entries()) {
    const x = PAGE.margin + i * (w + 30);
    doc.moveTo(x, lineY).lineTo(x + w, lineY).lineWidth(0.8).stroke('#94a3b8');
    doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(label, x, lineY + 5);
  }
}

function footer(doc: PDFKit.PDFDocument, book: PriceBook, job: Job, page: number, pages: number) {
  const y = PAGE.h - 40;
  doc.moveTo(PAGE.margin, y - 8).lineTo(PAGE.w - PAGE.margin, y - 8).lineWidth(0.6).stroke(C.line);
  doc.font('Helvetica').fontSize(7.5).fillColor(C.muted);
  doc.text([book.shop.name, book.shop.phone, book.shop.email].filter(Boolean).join('  ·  '), PAGE.margin, y, { lineBreak: false });
  doc.text(`${quoteNumber(job.id)}  ·  Page ${page} of ${pages}`, PAGE.w - PAGE.margin - 200, y, { width: 200, align: 'right', lineBreak: false });
}
