import type { Material } from '../../../shared/priceBook';

// An SVG <pattern> that looks roughly like the stone: speckles for granite and
// quartz, plus soft veins for marble-look materials. Seeded, so it never
// flickers between renders.

function rng(seedText: string) {
  let seed = [...seedText].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function StonePattern({ id, material, size = 48 }: { id: string; material: Material; size?: number }) {
  const random = rng(material.id);
  const { base, fleck, vein } = material.swatch;
  const isGranite = material.family === 'Granite';
  const fleckCount = isGranite ? 140 : 50;

  const flecks = Array.from({ length: fleckCount }, (_, i) => ({
    x: random() * size,
    y: random() * size,
    r: (isGranite ? 0.35 + random() * 0.9 : 0.2 + random() * 0.35),
    fill: fleck[i % fleck.length],
    opacity: 0.45 + random() * 0.5,
  }));

  const veins = vein
    ? Array.from({ length: 3 }, () => {
        const y0 = random() * size;
        const y1 = random() * size;
        return `M -4 ${y0} C ${size * 0.3} ${y0 + (random() - 0.5) * 30}, ${size * 0.7} ${y1 + (random() - 0.5) * 30}, ${size + 4} ${y1}`;
      })
    : [];

  return (
    <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
      <rect width={size} height={size} fill={base} />
      {veins.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={vein} strokeWidth={i === 0 ? 0.7 : 0.35} opacity={0.55} />
      ))}
      {flecks.map((f, i) => (
        <circle key={i} cx={f.x} cy={f.y} r={f.r} fill={f.fill} opacity={f.opacity} />
      ))}
    </pattern>
  );
}
