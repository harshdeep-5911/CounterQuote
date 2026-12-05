import type { EdgeProfileId, ShapeKind } from '../../../shared/design';

/** Little top-down pictures for the shape picker. */
export function ShapeIcon({ shape }: { shape: ShapeKind }) {
  const d = {
    rect: 'M4 8 H36 V18 H4 Z',
    L: 'M4 6 H36 V15 H13 V34 H4 Z',
    U: 'M4 6 H36 V34 H27 V15 H13 V34 H4 Z',
  }[shape];
  return (
    <svg viewBox="0 0 40 40" className="shape-icon" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** Side views of the slab edge, so the profiles are recognisable without a catalogue. */
export function EdgeIcon({ profile }: { profile: EdgeProfileId }) {
  const d = {
    eased: 'M2 6 H27 Q28 6 28 7 V15 Q28 16 27 16 H2 Z',
    bevel: 'M2 6 H23 L28 11 V16 H2 Z',
    bullnose: 'M2 6 H23 A5 5 0 0 1 23 16 H2 Z',
    ogee: 'M2 6 H20 Q24 6 24 9.5 Q24 12 28 12.5 V16 H2 Z',
    mitered: 'M2 3 H27 Q28 3 28 4 V19 Q28 20 27 20 H2 Z',
  }[profile];
  return (
    <svg viewBox="0 0 32 23" className="edge-icon" aria-hidden>
      <path d={d} />
      {profile === 'mitered' && <path d="M18 11.5 H28" className="edge-icon-seam" />}
    </svg>
  );
}
