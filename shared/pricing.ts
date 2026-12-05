import type { Design } from './design';
import { RUN_LABELS } from './design';
import { buildGeometry, type Geometry } from './geometry';
import { layoutCutouts } from './layout';
import { PRICE_BOOK, findCutout, findEdge, findMaterial, type PriceBook } from './priceBook';

// How a quote is built, line by line, the way a shop itemises it:
//   countertop sq ft × material rate (installed)
// + backsplash sq ft × the same material rate
// + finished edge, linear ft × profile upcharge (eased is included)
// + a flat fee per cutout, faucet hole and radius corner
// + optional tear-out
// and never less than the shop's minimum job.
//
// The same function runs in the browser (live price) and in the API (the price
// that gets saved), so the two can never disagree.

export interface QuoteLine {
  key: string;
  label: string;
  detail: string;
  amount: number;
}

export interface QuoteStats {
  countertopSqFt: number;
  backsplashSqFt: number;
  billedSqFt: number;
  finishedEdgeFt: number;
  wallEdgeFt: number;
  estimatedSeams: number;
  estimatedSlabs: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  minimumApplied: boolean;
  total: number;
  stats: QuoteStats;
  /** The design can't be built (e.g. a leg shorter than the other is deep). No price. */
  errors: string[];
  /** Priced, but someone should look (e.g. sinks don't fit on their run). */
  warnings: string[];
}

const SQ_IN_PER_SQ_FT = 144;
const SPACE_AROUND_CUTOUT = 3; // inches of stone kept between cutouts, and at run ends
const SPACE_FRONT_AND_BACK = 2; // minimum stone in front of and behind a cutout
const WASTE_FACTOR = 1.2; // offcuts when laying pieces out on slabs

/** Shops bill whole square feet and whole feet of edge, rounded up. */
const roundUp = (x: number) => Math.ceil(x - 1e-9);
const money = (x: number) => Math.round(x * 100) / 100;
const usd = (x: number) => `$${x.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export function priceDesign(design: Design, book: PriceBook = PRICE_BOOK): Quote {
  const geometry = buildGeometry(design);
  const errors = [...geometry.errors];
  const material = findMaterial(design.materialId, book);
  const edge = findEdge(design.edgeProfile, book);
  if (!material) errors.push(`Unknown material "${design.materialId}".`);
  if (!edge) errors.push(`Unknown edge profile "${design.edgeProfile}".`);
  if (!(design.backsplashHeight >= 0)) errors.push('Backsplash height cannot be negative.');
  design.cutouts.forEach((c) => {
    if (!findCutout(c.kind, book)) errors.push(`Unknown cutout "${c.kind}".`);
    if (c.run < 0 || c.run >= design.runs.length) errors.push('A cutout is on a run that does not exist.');
  });

  const stats = measure(design, geometry, book);
  if (errors.length || !material || !edge) {
    return { lines: [], subtotal: 0, minimumApplied: false, total: 0, stats, errors, warnings: [] };
  }

  const lines: QuoteLine[] = [];
  const add = (key: string, label: string, detail: string, amount: number) => lines.push({ key, label, detail, amount: money(amount) });

  const counterSqFt = roundUp(stats.countertopSqFt);
  add('countertop', `Countertop, ${material.name}`, `${counterSqFt} sq ft × ${usd(material.pricePerSqFt)}`, counterSqFt * material.pricePerSqFt);

  if (stats.backsplashSqFt > 0) {
    const splashSqFt = roundUp(stats.backsplashSqFt);
    add('backsplash', `Backsplash, ${design.backsplashHeight}" high`, `${splashSqFt} sq ft × ${usd(material.pricePerSqFt)}`, splashSqFt * material.pricePerSqFt);
  }

  const edgeFt = roundUp(stats.finishedEdgeFt);
  if (edgeFt > 0) {
    add('edge', `Edge: ${edge.name}`, edge.pricePerFt ? `${edgeFt} ft × ${usd(edge.pricePerFt)}` : `${edgeFt} ft, included`, edgeFt * edge.pricePerFt);
  }

  for (const type of book.cutouts) {
    const count = design.cutouts.filter((c) => c.kind === type.kind).length;
    if (count) add(`cutout-${type.kind}`, `${type.name} cutout`, `${count} × ${usd(type.price)}`, count * type.price);
  }

  // Only sinks are drilled for faucets; a stray count on a cooktop is ignored.
  const holes = design.cutouts.reduce((sum, c) => sum + (findCutout(c.kind, book)?.takesFaucetHoles ? Math.max(0, Math.floor(c.faucetHoles)) : 0), 0);
  if (holes) add('faucet-holes', 'Faucet holes', `${holes} × ${usd(book.faucetHole)}`, holes * book.faucetHole);

  const rounded = geometry.corners.filter((c) => c.rounded).length;
  if (rounded) add('radius-corners', 'Radius corners', `${rounded} × ${usd(book.radiusCorner)}`, rounded * book.radiusCorner);

  if (design.tearOut) add('tear-out', 'Remove old countertops', `${counterSqFt} sq ft × ${usd(book.tearOutPerSqFt)}`, counterSqFt * book.tearOutPerSqFt);

  const subtotal = money(lines.reduce((sum, l) => sum + l.amount, 0));
  const minimumApplied = subtotal < book.minimumJob;
  if (minimumApplied) add('minimum', 'Minimum job charge', `Jobs start at ${usd(book.minimumJob)}`, book.minimumJob - subtotal);

  return {
    lines,
    subtotal,
    minimumApplied,
    total: money(Math.max(subtotal, book.minimumJob)),
    stats,
    errors: [],
    warnings: warningsFor(design, geometry, book),
  };
}

function measure(design: Design, geometry: Geometry, book: PriceBook): QuoteStats {
  const finishedIn = geometry.edges.filter((e) => !e.isWall).reduce((s, e) => s + e.length, 0);
  const wallIn = geometry.edges.filter((e) => e.isWall).reduce((s, e) => s + e.length, 0);
  const splashHeight = Math.max(0, design.backsplashHeight || 0);
  const countertopSqIn = geometry.areaSqIn;
  const backsplashSqIn = wallIn * splashHeight;

  // Rough seam estimate: one at each corner where runs join, plus one wherever a
  // piece is longer than a slab. Shown for information, not charged.
  let seams = 0;
  if (!geometry.errors.length) {
    const pieces = pieceLengths(design);
    seams = pieces.length - 1 + pieces.reduce((s, len) => s + Math.max(0, Math.ceil(len / book.slab.length) - 1), 0);
  }
  const slabSqIn = book.slab.length * book.slab.width;

  return {
    countertopSqFt: countertopSqIn / SQ_IN_PER_SQ_FT,
    backsplashSqFt: backsplashSqIn / SQ_IN_PER_SQ_FT,
    billedSqFt: roundUp(countertopSqIn / SQ_IN_PER_SQ_FT) + roundUp(backsplashSqIn / SQ_IN_PER_SQ_FT),
    finishedEdgeFt: finishedIn / 12,
    wallEdgeFt: wallIn / 12,
    estimatedSeams: seams,
    estimatedSlabs: countertopSqIn > 0 ? Math.ceil(((countertopSqIn + backsplashSqIn) * WASTE_FACTOR) / slabSqIn) : 0,
  };
}

/** Lengths of the stone pieces if the back run goes full length and the side runs butt into it. */
function pieceLengths(design: Design): number[] {
  const { shape, runs } = design;
  if (shape === 'rect') return [runs[0].length];
  if (shape === 'L') return [runs[1].length, runs[0].length - runs[1].depth];
  return [runs[1].length, runs[0].length - runs[1].depth, runs[2].length - runs[1].depth];
}

function warningsFor(design: Design, geometry: Geometry, book: PriceBook): string[] {
  const warnings: string[] = [];
  const labels = RUN_LABELS[design.shape];

  // Check where each cutout actually sits (spread evenly, or where it was dragged).
  const placed = layoutCutouts(design, geometry, book);
  for (const p of placed) {
    const run = labels[p.region.run];
    const name = p.type.name.toLowerCase();
    // Room left at each end; a corner square is solid stone, so it needs none.
    const ends = [
      { kind: p.region.startsAt, room: p.center - p.size / 2 },
      { kind: p.region.endsAt, room: p.runLength - (p.center + p.size / 2) },
    ];
    const needed = ends.reduce((s, e) => s + (e.kind === 'corner' ? 0 : SPACE_AROUND_CUTOUT), 0);
    if (p.size + needed > p.runLength) {
      warnings.push(`${run} is too short for the ${name}.`);
    } else {
      for (const e of ends) {
        if (e.kind !== 'corner' && e.room < SPACE_AROUND_CUTOUT) {
          warnings.push(`The ${name} on ${run} is less than ${SPACE_AROUND_CUTOUT}" from the ${e.kind === 'seam' ? 'seam' : 'end of the counter'}.`);
        }
      }
    }
    const across = p.region.vertical ? p.region.w : p.region.h;
    if (p.type.depth + 2 * SPACE_FRONT_AND_BACK > across) warnings.push(`${run} is too shallow for the ${p.type.name.toLowerCase()}.`);
  }
  // Compare the real rectangles, both along the run and front-to-back: an outlet
  // by the wall and a cooktop further forward can share a stretch of run.
  placed.forEach((a, i) => placed.slice(i + 1).forEach((b) => {
    const gapX = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
    const gapY = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
    const overlap = gapX < 0 && gapY < 0;
    const clearance = Math.max(gapX, gapY);
    if (overlap || clearance < SPACE_FRONT_AND_BACK) {
      const where = a.region.run === b.region.run ? `on ${labels[a.region.run]}` : 'at the corner';
      warnings.push(`The ${a.type.name.toLowerCase()} and ${b.type.name.toLowerCase()} ${where} ${overlap ? 'overlap' : 'are too close together'}.`);
    }
  }));

  design.runs.forEach((r, i) => {
    if (r.depth > book.slab.width) warnings.push(`${labels[i]} is deeper than a slab (${book.slab.width}"), so it needs a seam along its length.`);
  });

  if (design.cutouts.some((c) => c.kind === 'farmhouse') && design.edgeProfile !== 'eased') {
    warnings.push('Farmhouse sinks are usually paired with an eased edge; check the profile with the customer.');
  }
  return warnings;
}
