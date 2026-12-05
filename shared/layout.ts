import type { Cutout, Design } from './design';
import type { Geometry, RunRegion } from './geometry';
import { PRICE_BOOK, findCutout, type CutoutType, type PriceBook } from './priceBook';

// Where each sink, cooktop or outlet sits on the counter. The drawing and the
// fit warnings both use this, so what you see is what gets checked.

export interface PlacedCutout {
  cutout: Cutout;
  type: CutoutType;
  region: RunRegion;
  /** Usable length of the run (inches). */
  runLength: number;
  /** Centre of the cutout along the run, from the run's start (inches). */
  center: number;
  /** Size along the run. */
  size: number;
  /** Rectangle in drawing coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Keeps a centre inside the run, so a cutout can't be dragged off the end. */
export function clampCenter(center: number, size: number, runLength: number): number {
  if (size >= runLength) return runLength / 2;
  return Math.min(Math.max(center, size / 2), runLength - size / 2);
}

export function layoutCutouts(design: Design, geometry: Geometry, book: PriceBook = PRICE_BOOK): PlacedCutout[] {
  const placed: PlacedCutout[] = [];

  for (const region of geometry.regions) {
    const onRun = design.cutouts.filter((c) => c.run === region.run);
    const runLength = region.vertical ? region.h : region.w;
    const across = region.vertical ? region.w : region.h;

    onRun.forEach((cutout, i) => {
      const type = findCutout(cutout.kind, book);
      if (!type) return;
      const depth = Math.min(type.depth, across - 2);
      const auto = (runLength * (i + 1)) / (onRun.length + 1);
      const center = clampCenter(cutout.position ?? auto, type.width, runLength);

      // Farmhouse sinks sit at the front edge, outlets near the wall; the rest
      // are centred front-to-back, nudged a little forward.
      const fromWall =
        cutout.kind === 'farmhouse' ? across - depth
        : cutout.kind === 'outlet' ? 2.5
        : Math.max(1, (across - depth) / 2 + 1);

      let x: number, y: number, w: number, h: number;
      if (!region.vertical) {
        w = type.width; h = depth;
        x = region.x + center - w / 2;
        y = region.y + fromWall;
      } else {
        w = depth; h = type.width;
        y = region.y + center - h / 2;
        x = region.wallSide === 'left' ? region.x + fromWall : region.x + region.w - fromWall - w;
      }
      placed.push({ cutout, type, region, runLength, center, size: type.width, x, y, w, h });
    });
  }
  return placed;
}

/** What a cutout's position is measured from, in words an installer would use. */
export function positionReference(region: RunRegion, shape: Design['shape']): string {
  if (shape === 'rect') return 'the left end';
  return region.vertical ? 'the corner' : 'the left corner';
}
