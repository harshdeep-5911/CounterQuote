import { DEFAULT_WALLS, RUN_LABELS, type Design, type Run, type ShapeKind } from './design';

// Turns runs (length × depth) into an outline polygon. Coordinates are inches,
// x to the right, y down, with the back wall along y = 0. Points go clockwise
// on screen, so for every edge the outside of the counter is on its left.
//
// Building one polygon (instead of adding rectangles) is what keeps the corner
// square of an L or U from being counted twice.

export interface Point {
  x: number;
  y: number;
}

export interface Edge {
  index: number;
  a: Point;
  b: Point;
  length: number;
  isWall: boolean;
}

export interface Corner {
  index: number;
  p: Point;
  /** Outside corner (true) or inside corner of an L/U (false). */
  convex: boolean;
  /** Only an exposed outside corner (both edges finished) can be rounded. */
  canRound: boolean;
  rounded: boolean;
}

/** The part of the counter that belongs to one run, minus shared corner squares. Sinks go here. */
export interface RunRegion {
  run: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vertical: boolean;
  /** Which side the wall is on, so faucet holes go behind the sink. */
  wallSide: 'top' | 'left' | 'right';
  /**
   * What each end of the run meets: the real end of the counter, the seam
   * where a side run joins the back, or the corner square, where the stone
   * just carries on. Only "end" and "seam" need clearance from a cutout.
   */
  startsAt: RunEnd;
  endsAt: RunEnd;
}

export type RunEnd = 'end' | 'seam' | 'corner';

export interface Geometry {
  points: Point[];
  edges: Edge[];
  corners: Corner[];
  regions: RunRegion[];
  areaSqIn: number;
  errors: string[];
}

function outline(shape: ShapeKind, runs: Run[]): Point[] {
  if (shape === 'rect') {
    const [{ length: L, depth: D }] = runs;
    return [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: D }, { x: 0, y: D }];
  }
  if (shape === 'L') {
    const [left, back] = runs;
    return [
      { x: 0, y: 0 },
      { x: back.length, y: 0 },
      { x: back.length, y: back.depth },
      { x: left.depth, y: back.depth },
      { x: left.depth, y: left.length },
      { x: 0, y: left.length },
    ];
  }
  const [left, back, right] = runs;
  const A = back.length;
  return [
    { x: 0, y: 0 },
    { x: A, y: 0 },
    { x: A, y: right.length },
    { x: A - right.depth, y: right.length },
    { x: A - right.depth, y: back.depth },
    { x: left.depth, y: back.depth },
    { x: left.depth, y: left.length },
    { x: 0, y: left.length },
  ];
}

function regionsFor(shape: ShapeKind, runs: Run[]): RunRegion[] {
  const labels = RUN_LABELS[shape];
  if (shape === 'rect') {
    const [r] = runs;
    return [{ run: 0, label: labels[0], x: 0, y: 0, w: r.length, h: r.depth, vertical: false, wallSide: 'top', startsAt: 'end', endsAt: 'end' }];
  }
  if (shape === 'L') {
    const [left, back] = runs;
    return [
      { run: 0, label: labels[0], x: 0, y: back.depth, w: left.depth, h: left.length - back.depth, vertical: true, wallSide: 'left', startsAt: 'seam', endsAt: 'end' },
      { run: 1, label: labels[1], x: left.depth, y: 0, w: back.length - left.depth, h: back.depth, vertical: false, wallSide: 'top', startsAt: 'corner', endsAt: 'end' },
    ];
  }
  const [left, back, right] = runs;
  return [
    { run: 0, label: labels[0], x: 0, y: back.depth, w: left.depth, h: left.length - back.depth, vertical: true, wallSide: 'left', startsAt: 'seam', endsAt: 'end' },
    { run: 1, label: labels[1], x: left.depth, y: 0, w: back.length - left.depth - right.depth, h: back.depth, vertical: false, wallSide: 'top', startsAt: 'corner', endsAt: 'corner' },
    { run: 2, label: labels[2], x: back.length - right.depth, y: back.depth, w: right.depth, h: right.length - back.depth, vertical: true, wallSide: 'right', startsAt: 'seam', endsAt: 'end' },
  ];
}

export function validateRuns(shape: ShapeKind, runs: Run[]): string[] {
  const labels = RUN_LABELS[shape];
  const errors: string[] = [];
  if (runs.length !== labels.length) return [`A ${shape} counter needs ${labels.length} run(s).`];

  runs.forEach((r, i) => {
    if (!(r.length > 0)) errors.push(`${labels[i]} length must be more than 0.`);
    if (!(r.depth > 0)) errors.push(`${labels[i]} depth must be more than 0.`);
  });
  if (errors.length) return errors;

  if (shape === 'L') {
    const [left, back] = runs;
    if (back.length <= left.depth) errors.push('Back must be longer than the Left run is deep.');
    if (left.length <= back.depth) errors.push('Left must be longer than the Back run is deep.');
  }
  if (shape === 'U') {
    const [left, back, right] = runs;
    if (back.length <= left.depth + right.depth) errors.push('Back must be longer than the Left and Right runs are deep together.');
    if (left.length <= back.depth) errors.push('Left must be longer than the Back run is deep.');
    if (right.length <= back.depth) errors.push('Right must be longer than the Back run is deep.');
  }
  return errors;
}

/** Shoelace formula: area of any simple polygon. */
export function polygonArea(points: Point[]): number {
  let twice = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    twice += p.x * q.y - q.x * p.y;
  });
  return Math.abs(twice) / 2;
}

export function buildGeometry(design: Design): Geometry {
  const { shape, runs } = design;
  const errors = validateRuns(shape, runs);
  const points = errors.length ? [] : outline(shape, runs);
  const n = points.length;
  const defaults = DEFAULT_WALLS[shape];

  const edges: Edge[] = points.map((a, i) => {
    const b = points[(i + 1) % n];
    return { index: i, a, b, length: Math.hypot(b.x - a.x, b.y - a.y), isWall: design.walls[i] ?? defaults[i] ?? false };
  });

  const corners: Corner[] = points.map((p, i) => {
    const before = edges[(i - 1 + n) % n];
    const after = edges[i];
    const prev = before.a;
    const next = after.b;
    // Clockwise on screen (y down): a positive cross product is a right turn, i.e. an outside corner.
    const cross = (p.x - prev.x) * (next.y - p.y) - (p.y - prev.y) * (next.x - p.x);
    const convex = cross > 0;
    const canRound = convex && !before.isWall && !after.isWall;
    return { index: i, p, convex, canRound, rounded: canRound && !!design.roundedCorners[i] };
  });

  return {
    points,
    edges,
    corners,
    regions: errors.length ? [] : regionsFor(shape, runs),
    areaSqIn: polygonArea(points),
    errors,
  };
}
