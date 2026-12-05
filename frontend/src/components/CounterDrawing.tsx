import { useId, useRef, useState } from 'react';
import type { Design } from '../../../shared/design';
import { formatInches } from '../../../shared/format';
import type { Corner, Edge, Geometry, Point } from '../../../shared/geometry';
import { clampCenter, layoutCutouts, positionReference, type PlacedCutout } from '../../../shared/layout';
import { PRICE_BOOK, findMaterial } from '../../../shared/priceBook';
import { StonePattern } from './StonePattern';

// Draws the counter to scale in inches. In the editor, edges and corners are
// clickable: an edge switches between "against a wall" and "finished edge",
// and an exposed outside corner switches between square and rounded.

const CORNER_RADIUS = 3; // inches, a common radius-corner size

interface Props {
  design: Design;
  geometry: Geometry;
  /** Thumbnail mode: no labels, no clicking. */
  compact?: boolean;
  /** Play a short "drawing itself" animation (used on the landing page). */
  animated?: boolean;
  onToggleWall?: (edge: number) => void;
  onToggleCorner?: (corner: number) => void;
  /** Drag a cutout to a new centre position along its run (inches). */
  onMoveCutout?: (id: string, position: number) => void;
}

const sub = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
const unit = (v: Point) => {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
};
/** Outward normal: points go clockwise on screen, so the outside is to the left of each edge. */
const outward = (e: Edge) => {
  const d = unit(sub(e.b, e.a));
  return { x: d.y, y: -d.x };
};

function outlinePath(geometry: Geometry) {
  const { points, corners } = geometry;
  const n = points.length;
  const parts: string[] = [];
  points.forEach((p, i) => {
    const corner = corners[i];
    if (!corner.rounded) {
      parts.push(`${i ? 'L' : 'M'} ${p.x} ${p.y}`);
      return;
    }
    const before = unit(sub(points[(i - 1 + n) % n], p));
    const after = unit(sub(points[(i + 1) % n], p));
    const start = { x: p.x + before.x * CORNER_RADIUS, y: p.y + before.y * CORNER_RADIUS };
    const end = { x: p.x + after.x * CORNER_RADIUS, y: p.y + after.y * CORNER_RADIUS };
    parts.push(`${i ? 'L' : 'M'} ${start.x} ${start.y} Q ${p.x} ${p.y} ${end.x} ${end.y}`);
  });
  return `${parts.join(' ')} Z`;
}

interface CutoutsProps {
  placed: PlacedCutout[];
  k: number;
  svgRef: React.RefObject<SVGSVGElement>;
  onMove?: (id: string, position: number) => void;
  reference: (region: PlacedCutout['region']) => string;
}

/** Each sink type looks like it does from above, so they can be told apart. */
function SinkShape({ kind, x, y, w, h, wallSide }: { kind: string; x: number; y: number; w: number; h: number; wallSide: string }) {
  const drain = <circle cx={x + w / 2} cy={y + h / 2} r={0.9} className="drain" />;
  const inset = 1.6;
  if (kind === 'vanity') {
    return (
      <>
        <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} className="sink" />
        <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2 - inset} ry={h / 2 - inset} className="bowl" />
        {drain}
      </>
    );
  }
  if (kind === 'dropin') {
    const rim = 1.4; // the sink's rim rests on the stone, past the cut
    return (
      <>
        <rect x={x - rim} y={y - rim} width={w + 2 * rim} height={h + 2 * rim} rx={3} className="sink rim" />
        <rect x={x + inset} y={y + inset} width={w - 2 * inset} height={h - 2 * inset} rx={2.2} className="bowl" />
        {drain}
      </>
    );
  }
  // Undermount and farmhouse: a basin under a clean cut.
  const apron = kind === 'farmhouse'
    ? wallSide === 'top' ? { x, y: y + h - 1.6, width: w, height: 1.6 }
    : wallSide === 'left' ? { x: x + w - 1.6, y, width: 1.6, height: h }
    : { x, y, width: 1.6, height: h }
    : null;
  return (
    <>
      <rect x={x} y={y} width={w} height={h} rx={kind === 'farmhouse' ? 1.2 : 2.5} className="sink" />
      <rect x={x + inset} y={y + inset} width={w - 2 * inset} height={h - 2 * inset} rx={2} className="bowl" />
      {apron && <rect {...apron} className="apron" />}
      {drain}
    </>
  );
}

/** Sinks, cooktops and outlets. In the editor they can be dragged along their run. */
function Cutouts({ placed, k, svgRef, onMove, reference }: CutoutsProps) {
  const [dragging, setDragging] = useState<{ id: string; grab: number } | null>(null);

  const toDrawing = (e: React.PointerEvent) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const alongOf = (p: PlacedCutout, point: { x: number; y: number }) =>
    p.region.vertical ? point.y - p.region.y : point.x - p.region.x;

  return (
    <>
      {placed.map((p) => {
        const { cutout, type, x, y, w, h, region } = p;
        const holes = type.takesFaucetHoles
          ? Array.from({ length: cutout.faucetHoles }, (_, i) => {
              const spread = (i - (cutout.faucetHoles - 1) / 2) * 3.2;
              if (region.wallSide === 'top') return { cx: x + w / 2 + spread, cy: y - 2.4 };
              if (region.wallSide === 'left') return { cx: x - 2.4, cy: y + h / 2 + spread };
              return { cx: x + w + 2.4, cy: y + h / 2 + spread };
            })
          : [];
        const isDragging = dragging?.id === cutout.id;
        const draggable = !!onMove;

        return (
          <g
            key={cutout.id}
            className={`cutout ${draggable ? 'draggable' : ''} ${isDragging ? 'dragging' : ''}`}
            onPointerDown={draggable ? (e) => {
              const point = toDrawing(e);
              if (!point) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging({ id: cutout.id, grab: alongOf(p, point) - p.center });
            } : undefined}
            onPointerMove={isDragging ? (e) => {
              const point = toDrawing(e);
              if (!point) return;
              const center = clampCenter(alongOf(p, point) - dragging!.grab, p.size, p.runLength);
              onMove!(cutout.id, Math.round(center * 4) / 4);
            } : undefined}
            onPointerUp={isDragging ? () => setDragging(null) : undefined}
            onPointerCancel={isDragging ? () => setDragging(null) : undefined}
          >
            {draggable && <title>{`${type.name}: drag along the ${region.label.toLowerCase()} run to move it`}</title>}
            {cutout.kind === 'cooktop' && (
              <>
                <rect x={x} y={y} width={w} height={h} rx={1} className="cooktop" />
                {[0.28, 0.72].flatMap((fx) => [0.3, 0.7].map((fy) => (
                  <circle key={`${fx}${fy}`} cx={x + w * fx} cy={y + h * fy} r={Math.min(w, h) * 0.17} className="burner" />
                )))}
              </>
            )}
            {cutout.kind === 'outlet' && (
              <>
                <rect x={x} y={y} width={w} height={h} rx={0.8} className="outlet" />
                <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.28} className="outlet-dot" />
              </>
            )}
            {type.takesFaucetHoles && <SinkShape kind={cutout.kind} x={x} y={y} w={w} h={h} wallSide={region.wallSide} />}
            {holes.map((hole, j) => <circle key={j} {...hole} r={0.75} className="faucet-hole" />)}
            {isDragging && (
              <text className="drag-label" fontSize={2.8 * k} textAnchor="middle"
                x={x + w / 2} y={region.vertical ? y - 2 * k : y + h + 4 * k}>
                {`centre ${formatInches(p.center)} from ${reference(region)}`}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}

export function CounterDrawing({ design, geometry, compact, animated, onToggleWall, onToggleCorner, onMoveCutout }: Props) {
  const patternId = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const material = findMaterial(design.materialId) ?? PRICE_BOOK.materials[0];

  if (geometry.errors.length) {
    return <div className="drawing-error">{compact ? 'Check measurements' : geometry.errors.join(' ')}</div>;
  }

  const xs = geometry.points.map((p) => p.x);
  const ys = geometry.points.map((p) => p.y);
  const width = Math.max(...xs);
  const height = Math.max(...ys);
  const k = Math.max(width, height) / 100; // one "unit" for strokes and text, so any size looks the same
  const pad = compact ? 6 * k : 16 * k;
  const viewBox = `${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}`;
  const wallThickness = 3.2 * k;

  const interactive = !compact && !!onToggleWall;

  return (
    <svg ref={svgRef} className={`drawing ${compact ? 'compact' : ''} ${animated ? 'animated' : ''}`} viewBox={viewBox} role="img" aria-label="Countertop drawing">
      <defs>
        <StonePattern id={`stone-${patternId}`} material={material} />
        <pattern id={`hatch-${patternId}`} width={1.4 * k} height={1.4 * k} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2={1.4 * k} className="hatch-line" strokeWidth={0.5 * k} />
        </pattern>
      </defs>

      {/* Walls, drawn as hatched bands just outside the counter */}
      {geometry.edges.filter((e) => e.isWall).map((e) => {
        const n = outward(e);
        const a2 = { x: e.a.x + n.x * wallThickness, y: e.a.y + n.y * wallThickness };
        const b2 = { x: e.b.x + n.x * wallThickness, y: e.b.y + n.y * wallThickness };
        return (
          <polygon key={`wall-${e.index}`} points={`${e.a.x},${e.a.y} ${e.b.x},${e.b.y} ${b2.x},${b2.y} ${a2.x},${a2.y}`}
            fill={`url(#hatch-${patternId})`} className="wall" />
        );
      })}

      {/* Backsplash: a strip of the same stone standing against each wall */}
      {design.backsplashHeight > 0 && geometry.edges.filter((e) => e.isWall).map((e) => {
        const n = outward(e);
        const t = Math.min(wallThickness, 1.2 * k + design.backsplashHeight * 0.08 * k);
        const a2 = { x: e.a.x + n.x * t, y: e.a.y + n.y * t };
        const b2 = { x: e.b.x + n.x * t, y: e.b.y + n.y * t };
        return (
          <polygon key={`splash-${e.index}`} points={`${e.a.x},${e.a.y} ${e.b.x},${e.b.y} ${b2.x},${b2.y} ${a2.x},${a2.y}`}
            fill={`url(#stone-${patternId})`} className="splash" strokeWidth={0.25 * k} />
        );
      })}

      <path d={outlinePath(geometry)} fill={`url(#stone-${patternId})`} className="counter" strokeWidth={0.35 * k} />

      {/* Where runs join: a dashed line for the likely seam */}
      {!compact && design.shape !== 'rect' && geometry.regions
        .filter((r) => r.vertical)
        .map((r) => (
          <line key={`seam-${r.run}`} x1={r.x} y1={r.y} x2={r.x + r.w} y2={r.y} className="seam" strokeWidth={0.3 * k} strokeDasharray={`${k} ${k}`} />
        ))}

      <Cutouts placed={layoutCutouts(design, geometry)} k={k} svgRef={svgRef} onMove={interactive ? onMoveCutout : undefined}
        reference={(region) => positionReference(region, design.shape)} />

      {/* Finished edges: a coloured line along the exposed front and ends */}
      {geometry.edges.filter((e) => !e.isWall).map((e) => (
        <line key={`fin-${e.index}`} x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} className="finished-edge" strokeWidth={0.9 * k} pathLength={1} style={{ animationDelay: `${0.5 + e.index * 0.12}s` }} />
      ))}

      {!compact && geometry.regions.map((r) => (
        <text key={`label-${r.run}`} className="run-label" fontSize={2.6 * k}
          x={r.vertical ? r.x + r.w / 2 : r.x + 2.5 * k}
          y={r.vertical ? r.y + r.h - 2.5 * k : r.y + r.h - 2.2 * k}
          textAnchor={r.vertical ? 'middle' : 'start'}>
          {r.label.toUpperCase()}
        </text>
      ))}

      {!compact && geometry.edges.map((e) => {
        const n = outward(e);
        const offset = (e.isWall ? wallThickness + 4.5 * k : 5 * k);
        const mid = { x: (e.a.x + e.b.x) / 2 + n.x * offset, y: (e.a.y + e.b.y) / 2 + n.y * offset };
        return (
          <g key={`edge-${e.index}`} className={`edge-hit ${interactive ? 'clickable' : ''}`}
            onClick={interactive ? () => onToggleWall!(e.index) : undefined}>
            <title>{e.isWall ? 'Against a wall. Click to make it a finished edge.' : 'Finished edge. Click to put it against a wall.'}</title>
            <line x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} strokeWidth={5 * k} className="edge-target" />
            <text x={mid.x} y={mid.y} fontSize={3.1 * k} style={{ animationDelay: `${0.9 + e.index * 0.1}s` }} className={`dimension ${e.isWall ? 'is-wall' : ''}`}
              textAnchor="middle" dominantBaseline="middle">
              {formatInches(e.length)}
            </text>
          </g>
        );
      })}

      {/* Rounded corners are only 3" at true scale, so highlight the curve and label it */}
      {!compact && geometry.corners.filter((c) => c.rounded).map((c) => {
        const n = geometry.points.length;
        const before = unit(sub(geometry.points[(c.index - 1 + n) % n], c.p));
        const after = unit(sub(geometry.points[(c.index + 1) % n], c.p));
        const start = { x: c.p.x + before.x * CORNER_RADIUS, y: c.p.y + before.y * CORNER_RADIUS };
        const end = { x: c.p.x + after.x * CORNER_RADIUS, y: c.p.y + after.y * CORNER_RADIUS };
        const out = unit({ x: -(before.x + after.x), y: -(before.y + after.y) });
        const label = { x: c.p.x + out.x * 7.5 * k, y: c.p.y + out.y * 7.5 * k };
        return (
          <g key={`radius-${c.index}`} className="radius-mark">
            <path d={`M ${start.x} ${start.y} Q ${c.p.x} ${c.p.y} ${end.x} ${end.y}`} strokeWidth={1.3 * k} />
            <text x={label.x} y={label.y} fontSize={2.6 * k} textAnchor="middle" dominantBaseline="middle">{`R ${formatInches(CORNER_RADIUS)}`}</text>
          </g>
        );
      })}

      {interactive && geometry.corners.filter((c: Corner) => c.canRound).map((c) => (
        <g key={`corner-${c.index}`} className="corner-handle" onClick={() => onToggleCorner?.(c.index)}>
          <title>{c.rounded ? 'Rounded corner. Click for a square corner.' : 'Square corner. Click to round it.'}</title>
          <circle cx={c.p.x} cy={c.p.y} r={2.2 * k} className={c.rounded ? 'on' : ''} strokeWidth={0.45 * k} />
        </g>
      ))}
    </svg>
  );
}
