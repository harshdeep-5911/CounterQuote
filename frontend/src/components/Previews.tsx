import { useId } from 'react';
import type { EdgeProfileId } from '../../../shared/design';
import { formatMoney } from '../../../shared/format';
import type { Material } from '../../../shared/priceBook';
import { StonePattern } from './StonePattern';

// Two side-view pictures for the options panel: the edge profile cut into the
// chosen stone, and how high the backsplash stands on the wall.

/** Slab cross-sections, front edge on the right. The slab is 3 cm (about 1¼") thick: 30 units here. */
const PROFILES: Record<EdgeProfileId, string> = {
  eased: 'M0 40 H246 Q250 40 250 44 V66 Q250 70 246 70 H0 Z',
  bevel: 'M0 40 H238 L250 52 V70 H0 Z',
  bullnose: 'M0 40 H235 A15 15 0 0 1 235 70 H0 Z',
  ogee: 'M0 40 H230 C240 40 241 47 241 51 C241 56 250 56 250 62 V70 H0 Z',
  mitered: 'M0 40 H246 Q250 40 250 44 V96 Q250 100 246 100 H222 V70 H0 Z',
};

interface EdgePreviewProps {
  profile: EdgeProfileId;
  profileName: string;
  material: Material;
  pricePerFt: number;
  finishedFt: number;
}

export function EdgePreview({ profile, profileName, material, pricePerFt, finishedFt }: EdgePreviewProps) {
  const id = useId().replace(/:/g, '');
  const thick = profile === 'mitered';
  const ft = Math.ceil(finishedFt - 1e-9);

  return (
    <div className="preview edge-preview">
      <svg viewBox="120 16 180 92" aria-label={`${profileName} edge, side view`}>
        <defs>
          <StonePattern id={`ep-${id}`} material={material} size={60} />
          <linearGradient id={`shade-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#000" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        {/* cabinet under the counter */}
        <rect x="0" y={thick ? 100 : 70} width="216" height="30" className="preview-cabinet" />
        <g key={profile} className="preview-swap">
          <path d={PROFILES[profile]} fill={`url(#ep-${id})`} />
          <path d={PROFILES[profile]} fill={`url(#shade-${id})`} className="preview-outline" />
          {thick && <line x1="222" y1="70" x2="250" y2="70" className="preview-glue" />}
        </g>
        {/* thickness dimension */}
        <line x1="262" y1="40" x2="262" y2={thick ? 100 : 70} className="preview-dim" />
        <line x1="258" y1="40" x2="266" y2="40" className="preview-dim" />
        <line x1="258" y1={thick ? 100 : 70} x2="266" y2={thick ? 100 : 70} className="preview-dim" />
        <text x="270" y={thick ? 74 : 59} className="preview-dim-text">{thick ? '2½"' : '1¼"'}</text>
        <text x="126" y="30" className="preview-label">SIDE VIEW · FRONT EDGE</text>
      </svg>
      <div className="preview-caption">
        <strong>{profileName}</strong>
        <span className="muted small">
          {pricePerFt ? `${ft} ft of finished edge × ${formatMoney(pricePerFt)} = ${formatMoney(ft * pricePerFt)}` : `Included on all ${ft} ft of finished edge`}
        </span>
      </div>
    </div>
  );
}

/** Side view of the wall: counter, then the splash standing on it, drawn to scale up to the wall cabinets. */
export function BacksplashPreview({ height, material }: { height: number; material: Material }) {
  const id = useId().replace(/:/g, '');
  const scale = 4.2; // px per inch
  const counterTop = 100;
  const splashTop = counterTop - height * scale;

  return (
    <div className="preview splash-preview">
      <svg viewBox="0 0 280 130" aria-label={height ? `${height} inch backsplash, side view` : 'No backsplash'}>
        <defs><StonePattern id={`bp-${id}`} material={material} size={40} /></defs>
        <rect x="0" y="0" width="34" height="130" className="preview-wall" />
        <rect x="34" y="0" width="70" height="20" rx="2" className="preview-cabinet" />
        <text x="69" y="13" className="preview-label" textAnchor="middle">wall cabinet</text>
        <rect x="34" y={counterTop} width="200" height="7" fill={`url(#bp-${id})`} className="preview-outline" />
        <rect x="34" y={counterTop + 7} width="190" height="23" className="preview-cabinet" />
        {height > 0 && (
          <g key={height} className="preview-grow">
            <rect x="34" y={splashTop} width="5" height={counterTop - splashTop} fill={`url(#bp-${id})`} className="preview-outline" />
            <line x1="48" y1={splashTop} x2="48" y2={counterTop} className="preview-dim" />
            <text x="54" y={(splashTop + counterTop) / 2 + 4} className="preview-dim-text">{height}" high</text>
          </g>
        )}
        <text x="230" y={counterTop - 6} className="preview-label" textAnchor="end">countertop</text>
      </svg>
    </div>
  );
}
