import { describe, expect, it } from 'vitest';
import { changeShape, newDesign, type Design } from './design';
import { formatInches } from './format';
import { buildGeometry } from './geometry';
import { priceDesign } from './pricing';

const rect = (length: number, depth: number, extra: Partial<Design> = {}): Design => ({
  ...newDesign('rect'),
  runs: [{ length, depth }],
  cutouts: [],
  backsplashHeight: 0,
  ...extra,
});

describe('geometry', () => {
  it('counts the corner square of an L once', () => {
    const g = buildGeometry(newDesign('L')); // Left 96 × 25.5, Back 120 × 25.5
    expect(g.areaSqIn).toBeCloseTo(120 * 25.5 + (96 - 25.5) * 25.5);
    expect(g.areaSqIn).toBeLessThan((120 + 96) * 25.5); // the naive sum double counts
  });

  it('counts both corner squares of a U once', () => {
    const g = buildGeometry(newDesign('U')); // 84 / 120 / 84, all 25.5 deep
    expect(g.areaSqIn).toBeCloseTo(120 * 25.5 + 2 * (84 - 25.5) * 25.5);
  });

  it('finds the inside corner of an L and does not let it be rounded', () => {
    const g = buildGeometry(newDesign('L'));
    const inside = g.corners.filter((c) => !c.convex);
    expect(inside).toHaveLength(1);
    expect(inside[0].p).toEqual({ x: 25.5, y: 25.5 });
    expect(inside[0].canRound).toBe(false);
  });

  it('only allows rounding where two finished edges meet', () => {
    const g = buildGeometry(rect(96, 25.5)); // back wall only
    expect(g.corners.map((c) => c.canRound)).toEqual([false, false, true, true]);
  });

  it('rejects legs that would overlap', () => {
    const d = newDesign('L');
    d.runs[1].length = 20; // back shorter than the left run is deep
    expect(buildGeometry(d).errors).toHaveLength(1);
    expect(priceDesign(d).total).toBe(0);
  });
});

describe('pricing', () => {
  it('prices the default L kitchen line by line', () => {
    const q = priceDesign(newDesign('L')); // Granite level 1 at $55, 4" splash, one undermount sink
    expect(q.errors).toEqual([]);
    expect(q.stats.countertopSqFt).toBeCloseTo(33.73, 2);
    expect(q.stats.finishedEdgeFt).toBe(18); // 25.5 + 94.5 + 70.5 + 25.5 inches
    expect(q.lines.map((l) => [l.key, l.amount])).toEqual([
      ['countertop', 34 * 55],
      ['backsplash', 6 * 55], // 216" of wall × 4" = 6 sq ft
      ['edge', 0], // eased is included
      ['cutout-undermount', 250],
      ['faucet-holes', 35],
    ]);
    expect(q.total).toBe(2485);
  });

  it('charges edge upgrades per foot of finished edge only, rounded up', () => {
    const q = priceDesign(rect(96, 25.5, { edgeProfile: 'ogee' }));
    // 25.5 + 96 + 25.5 = 147" = 12.25 ft -> 13 ft; the wall edge is not charged.
    expect(q.lines.find((l) => l.key === 'edge')?.amount).toBe(13 * 28);
  });

  it('bills whole square feet without rounding an exact number up', () => {
    const q = priceDesign(rect(96, 25.5)); // exactly 17 sq ft
    expect(q.lines[0].detail).toBe('17 sq ft × $55');
  });

  it('charges radius corners only on exposed outside corners', () => {
    const q = priceDesign(rect(96, 25.5, { roundedCorners: [true, true, true, true] }));
    expect(q.lines.find((l) => l.key === 'radius-corners')?.detail).toBe('2 × $50');
  });

  it('applies the minimum job charge to a small vanity', () => {
    const q = priceDesign(rect(36, 22, { cutouts: [{ id: 'a', kind: 'vanity', run: 0, faucetHoles: 1 }] }));
    expect(q.subtotal).toBe(6 * 55 + 175 + 35);
    expect(q.minimumApplied).toBe(true);
    expect(q.total).toBe(750);
  });

  it('warns when sinks do not fit on their run', () => {
    const q = priceDesign(rect(40, 25.5, { cutouts: [
      { id: 'a', kind: 'undermount', run: 0, faucetHoles: 0 },
      { id: 'b', kind: 'cooktop', run: 0, faucetHoles: 0 },
    ] }));
    expect(q.warnings.join(' ')).toMatch(/overlap/);
  });

  it('estimates a seam at each joint and in runs longer than a slab', () => {
    expect(priceDesign(newDesign('L')).stats.estimatedSeams).toBe(1);
    expect(priceDesign(rect(140, 25.5)).stats.estimatedSeams).toBe(1);
  });

  it('keeps material and sinks when the shape changes', () => {
    const d = { ...newDesign('U'), materialId: 'quartz-2' };
    d.cutouts[0].run = 2;
    const rectD = changeShape(d, 'rect');
    expect(rectD.materialId).toBe('quartz-2');
    expect(rectD.cutouts[0].run).toBe(0);
  });
});

describe('format', () => {
  it('reads like a tape measure', () => {
    expect(formatInches(25.5)).toBe('25½"');
    expect(formatInches(96)).toBe('96"');
    expect(formatInches(0.25)).toBe('¼"');
  });
});

describe('cutout fit', () => {
  it('fits a 30" cooktop on a standard 25½" deep run without a warning', () => {
    const q = priceDesign(rect(96, 25.5, { cutouts: [{ id: 'c', kind: 'cooktop', run: 0, faucetHoles: 0 }] }));
    expect(q.warnings).toEqual([]);
  });

  it('warns when a run is too shallow for its sink', () => {
    const q = priceDesign(rect(96, 16, { cutouts: [{ id: 's', kind: 'undermount', run: 0, faucetHoles: 1 }] }));
    expect(q.warnings.join(' ')).toMatch(/too shallow/);
  });
});

describe('cutout placement', () => {
  it('uses a dragged position and warns when it runs off the end', () => {
    const moved = rect(96, 25.5, { cutouts: [{ id: 's', kind: 'undermount', run: 0, faucetHoles: 1, position: 16 }] });
    expect(priceDesign(moved).warnings.join(' ')).toMatch(/from the end of the counter/);
    moved.cutouts[0].position = 48;
    expect(priceDesign(moved).warnings).toEqual([]);
  });

  it('never charges faucet holes on a cooktop or outlet', () => {
    const q = priceDesign(rect(96, 25.5, { cutouts: [
      { id: 'c', kind: 'cooktop', run: 0, faucetHoles: 3, position: 30 },
      { id: 'o', kind: 'outlet', run: 0, faucetHoles: 2, position: 80 },
    ] }));
    expect(q.lines.find((l) => l.key === 'faucet-holes')).toBeUndefined();
    expect(q.lines.find((l) => l.key === 'cutout-outlet')?.amount).toBe(75);
  });
});

describe('cutout fit on L and U counters', () => {
  // A U like a real saved job: deep side runs, an outlet by the wall beside a cooktop.
  const uKitchen = (cutouts: Design['cutouts']): Design => ({
    ...newDesign('U'),
    runs: [{ length: 85, depth: 40 }, { length: 150, depth: 30 }, { length: 85, depth: 40 }],
    cutouts,
  });

  it('does not flag an outlet by the wall as overlapping a cooktop further forward', () => {
    const q = priceDesign(uKitchen([
      { id: 'c', kind: 'cooktop', run: 0, faucetHoles: 0, position: 29 },
      { id: 'o', kind: 'outlet', run: 0, faucetHoles: 0, position: 16 },
    ]));
    expect(q.warnings).toEqual([]);
  });

  it('still flags cutouts whose rectangles really overlap', () => {
    const q = priceDesign(uKitchen([
      { id: 'a', kind: 'undermount', run: 1, faucetHoles: 1, position: 30 },
      { id: 'b', kind: 'cooktop', run: 1, faucetHoles: 0, position: 45 },
    ]));
    expect(q.warnings.join(' ')).toMatch(/overlap/);
  });

  it('lets a cutout sit right up to an inside corner, where the stone carries on', () => {
    const q = priceDesign(uKitchen([{ id: 'o', kind: 'outlet', run: 1, faucetHoles: 0, position: 68 }]));
    expect(q.warnings).toEqual([]);
  });

  it('warns when a cutout on a side run is too close to the seam', () => {
    const q = priceDesign(uKitchen([{ id: 'v', kind: 'vanity', run: 2, faucetHoles: 1, position: 9 }]));
    expect(q.warnings.join(' ')).toMatch(/from the seam/);
  });
});
