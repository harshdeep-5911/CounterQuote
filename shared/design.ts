// What a drawn counter is. This is the single shape of data that the editor
// edits, the API saves, and the pricing reads. All lengths are in inches,
// because that is how installers measure.

export type ShapeKind = 'rect' | 'L' | 'U';

export type EdgeProfileId = 'eased' | 'bevel' | 'bullnose' | 'ogee' | 'mitered';

export type CutoutKind = 'undermount' | 'dropin' | 'farmhouse' | 'vanity' | 'cooktop' | 'outlet';

/** One straight run of counter. An L has two runs, a U has three. */
export interface Run {
  /** Measured along the wall, from the outside corner to the end. */
  length: number;
  /** Wall to front edge. Standard kitchen depth is 25.5". */
  depth: number;
}

export interface Cutout {
  id: string;
  kind: CutoutKind;
  /** Index into `runs`: which run the cutout sits on. */
  run: number;
  /** Faucet, soap-dispenser or sprayer holes drilled behind a sink. Only sinks have them. */
  faucetHoles: number;
  /**
   * Where the centre of the cutout sits, in inches from the start of its run
   * (left end for a horizontal run, back-wall end for a side run).
   * Left out = spread evenly along the run.
   */
  position?: number;
}

export interface Design {
  shape: ShapeKind;
  runs: Run[];
  materialId: string;
  edgeProfile: EdgeProfileId;
  /** One flag per outline edge: true = against a wall, false = exposed and finished. */
  walls: boolean[];
  /** One flag per outline corner: true = rounded (radius) corner. */
  roundedCorners: boolean[];
  /** 0 for none, 4 for a standard splash, ~18 for full height. */
  backsplashHeight: number;
  cutouts: Cutout[];
  tearOut: boolean;
}

export const SHAPE_NAMES: Record<ShapeKind, string> = {
  rect: 'Straight',
  L: 'L-shape',
  U: 'U-shape',
};

/** Run names, in the same order as `Design.runs`. */
export const RUN_LABELS: Record<ShapeKind, string[]> = {
  rect: ['Counter'],
  L: ['Left', 'Back'],
  U: ['Left', 'Back', 'Right'],
};

/** Which outline edges sit against a wall when a shape is first drawn. */
export const DEFAULT_WALLS: Record<ShapeKind, boolean[]> = {
  rect: [true, false, false, false],
  L: [true, false, false, false, false, true],
  U: [true, true, false, false, false, false, false, true],
};

const STANDARD_DEPTH = 25.5;

const DEFAULT_RUNS: Record<ShapeKind, Run[]> = {
  rect: [{ length: 96, depth: STANDARD_DEPTH }],
  L: [
    { length: 96, depth: STANDARD_DEPTH },
    { length: 120, depth: STANDARD_DEPTH },
  ],
  U: [
    { length: 84, depth: STANDARD_DEPTH },
    { length: 120, depth: STANDARD_DEPTH },
    { length: 84, depth: STANDARD_DEPTH },
  ],
};

/** The run a sink goes on by default: the back wall. */
export const MAIN_RUN: Record<ShapeKind, number> = { rect: 0, L: 1, U: 1 };

export const newId = () => Math.random().toString(36).slice(2, 10);

export function newDesign(shape: ShapeKind = 'L'): Design {
  return {
    shape,
    runs: DEFAULT_RUNS[shape].map((r) => ({ ...r })),
    materialId: 'granite-1',
    edgeProfile: 'eased',
    walls: [...DEFAULT_WALLS[shape]],
    roundedCorners: DEFAULT_WALLS[shape].map(() => false),
    backsplashHeight: 4,
    cutouts: [{ id: newId(), kind: 'undermount', run: MAIN_RUN[shape], faucetHoles: 1 }],
    tearOut: false,
  };
}

/** Switch shape but keep everything that still makes sense (material, edge, splash, sinks). */
export function changeShape(design: Design, shape: ShapeKind): Design {
  const fresh = newDesign(shape);
  const runCount = fresh.runs.length;
  return {
    ...design,
    shape,
    runs: fresh.runs,
    walls: fresh.walls,
    roundedCorners: fresh.roundedCorners,
    cutouts: design.cutouts.map((c) => ({ ...c, run: c.run < runCount ? c.run : MAIN_RUN[shape] })),
  };
}
