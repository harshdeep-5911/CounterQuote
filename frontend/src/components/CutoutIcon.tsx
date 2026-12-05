import type { CutoutKind } from '../../../shared/design';

// Top-down pictures of each cutout sitting in a piece of stone, so the
// difference between, say, an undermount and a drop-in sink is visible.
// The wall is at the top, the front edge of the counter at the bottom.

export function CutoutIcon({ kind }: { kind: CutoutKind }) {
  return (
    <svg viewBox="0 0 64 44" className="cutout-icon" aria-hidden>
      <rect x="0" y="0" width="64" height="44" rx="5" className="ci-stone" />
      <line x1="0" y1="1" x2="64" y2="1" className="ci-wall" />
      <line x1="2" y1="43" x2="62" y2="43" className="ci-front" />
      {kind === 'undermount' && (
        <>
          <rect x="14" y="11" width="36" height="24" rx="5" className="ci-basin" />
          <rect x="17" y="14" width="30" height="18" rx="4" className="ci-bowl" />
          <circle cx="32" cy="23" r="1.8" className="ci-drain" />
          <circle cx="32" cy="6" r="1.6" className="ci-hole" />
        </>
      )}
      {kind === 'dropin' && (
        <>
          <rect x="11" y="9" width="42" height="28" rx="5" className="ci-rim" />
          <rect x="15" y="13" width="34" height="20" rx="4" className="ci-bowl" />
          <circle cx="32" cy="23" r="1.8" className="ci-drain" />
          <circle cx="32" cy="5" r="1.6" className="ci-hole" />
        </>
      )}
      {kind === 'farmhouse' && (
        <>
          <rect x="14" y="12" width="36" height="32" rx="3" className="ci-basin" />
          <rect x="17" y="15" width="30" height="23" rx="3" className="ci-bowl" />
          <rect x="14" y="39" width="36" height="5" className="ci-apron" />
          <circle cx="32" cy="26" r="1.8" className="ci-drain" />
          <circle cx="32" cy="7" r="1.6" className="ci-hole" />
        </>
      )}
      {kind === 'vanity' && (
        <>
          <ellipse cx="32" cy="24" rx="15" ry="11" className="ci-basin" />
          <ellipse cx="32" cy="24" rx="12" ry="8.5" className="ci-bowl" />
          <circle cx="32" cy="25" r="1.6" className="ci-drain" />
          <circle cx="32" cy="7" r="1.6" className="ci-hole" />
        </>
      )}
      {kind === 'cooktop' && (
        <>
          <rect x="12" y="9" width="40" height="27" rx="2" className="ci-glass" />
          {[[22, 17], [42, 17], [22, 29], [42, 29]].map(([cx, cy]) => (
            <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={cx === 22 && cy === 17 ? 5 : 4} className="ci-burner" />
          ))}
        </>
      )}
      {kind === 'outlet' && (
        <>
          <rect x="25" y="10" width="14" height="14" rx="3" className="ci-outlet" />
          <rect x="29.5" y="14" width="1.6" height="4" rx="0.5" className="ci-slot" />
          <rect x="33" y="14" width="1.6" height="4" rx="0.5" className="ci-slot" />
          <circle cx="32" cy="20.5" r="1.1" className="ci-slot" />
        </>
      )}
    </svg>
  );
}
