import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SHAPE_NAMES, newDesign, type Design } from '../../../shared/design';
import { formatMoney } from '../../../shared/format';
import { buildGeometry } from '../../../shared/geometry';
import { findMaterial } from '../../../shared/priceBook';
import { priceDesign } from '../../../shared/pricing';
import { CounterDrawing } from '../components/CounterDrawing';
import { useAnimatedNumber } from '../useAnimatedNumber';

// Three real designs, priced by the real pricing code, shown in turn in the hero.
function demoDesigns(): Design[] {
  const vanity = newDesign('rect');
  vanity.runs = [{ length: 72, depth: 22 }];
  vanity.materialId = 'marble';
  vanity.cutouts = [
    { id: 'a', kind: 'vanity', run: 0, faucetHoles: 1 },
    { id: 'b', kind: 'vanity', run: 0, faucetHoles: 1 },
  ];
  vanity.roundedCorners = [false, false, true, true];

  const kitchen = newDesign('L');
  kitchen.materialId = 'quartz-2';
  kitchen.edgeProfile = 'bevel';
  kitchen.cutouts.push({ id: 'c', kind: 'cooktop', run: 0, faucetHoles: 0 });

  const u = newDesign('U');
  u.materialId = 'granite-2';
  u.edgeProfile = 'bullnose';
  u.cutouts = [
    { id: 'd', kind: 'farmhouse', run: 1, faucetHoles: 1 },
    { id: 'e', kind: 'cooktop', run: 2, faucetHoles: 0 },
  ];
  return [kitchen, u, vanity];
}

function HeroDemo() {
  const designs = useMemo(demoDesigns, []);
  const [index, setIndex] = useState(0);
  const design = designs[index];
  const geometry = useMemo(() => buildGeometry(design), [design]);
  const quote = useMemo(() => priceDesign(design), [design]);
  const total = useAnimatedNumber(quote.total, 900);

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % designs.length), 5200);
    return () => clearInterval(timer);
  }, [designs.length]);

  return (
    <div className="hero-demo">
      <div className="demo-window">
        <div className="demo-bar">
          <span className="dot" /><span className="dot" /><span className="dot" />
          <span className="demo-title">{SHAPE_NAMES[design.shape]} · {findMaterial(design.materialId)?.name}</span>
        </div>
        <div className="demo-canvas" key={index}>
          <CounterDrawing design={design} geometry={geometry} animated />
        </div>
      </div>

      <div className="demo-quote" key={`q-${index}`}>
        <span className="eyebrow">Live quote</span>
        <ul>
          {quote.lines.slice(0, 4).map((line, i) => (
            <li key={line.key} style={{ animationDelay: `${0.6 + i * 0.15}s` }}>
              <span>{line.label.replace(/,.*$/, '')}</span>
              <strong>{line.amount ? formatMoney(line.amount) : 'Incl.'}</strong>
            </li>
          ))}
        </ul>
        <div className="demo-total">
          <span>Total</span>
          <strong>{formatMoney(total)}</strong>
        </div>
      </div>

      <div className="demo-dots" role="tablist" aria-label="Example counters">
        {designs.map((d, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === index} aria-label={SHAPE_NAMES[d.shape]}
            className={i === index ? 'active' : ''} onClick={() => setIndex(i)} />
        ))}
      </div>
    </div>
  );
}

const STEPS = [
  { title: 'Draw the shape', text: 'Pick straight, L or U and type the wall lengths. The drawing stays to scale.' },
  { title: 'Choose the finish', text: 'Stone tier, edge profile, sinks, cooktop, backsplash: one click each.' },
  { title: 'Send the number', text: 'An itemised quote that shows exactly where every dollar comes from.' },
];

const FEATURES = [
  { icon: 'M4 18 L4 6 L20 6 L20 11 L10 11 L10 18 Z', title: 'Counted once, not twice', text: 'L and U corners are measured as one outline, so the corner square is never billed twice.' },
  { icon: 'M4 12 H20 M4 7 H20 M4 17 H13', title: 'Priced like a fabricator', text: 'Square feet by stone tier, edges by the linear foot, flat fees per cutout, and a minimum job.' },
  { icon: 'M12 4 A8 8 0 1 1 11.9 4 M12 8 V12 L15 14', title: 'Live while you draw', text: 'Click an edge to put it against a wall and watch the edge footage and price update.' },
  { icon: 'M6 4 H18 V20 H6 Z M9 8 H15 M9 12 H15 M9 16 H12', title: 'Every number explained', text: 'Each line shows its quantity and rate. Warnings flag sinks that will not fit.' },
];

/** Fades sections in as they scroll into view. */
function useReveal() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          observer.unobserve(e.target);
        }
      }),
      { threshold: 0.15 },
    );
    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}

export function LandingPage() {
  useReveal();
  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-glow" aria-hidden />
        <div className="hero-copy">
          <span className="pill">Countertop quoting for stone shops</span>
          <h1>
            Draw the counter.<br />
            <span className="gradient-text">Get the price.</span>
          </h1>
          <p className="lead">
            CounterQuote turns a quick sketch into an itemised, shop-ready estimate: area, edges, sinks and
            extras priced the way fabricators actually bill.
          </p>
          <div className="hero-actions">
            <Link to="/jobs/new" className="button large">Start a quote <span aria-hidden>→</span></Link>
            <Link to="/jobs" className="button large ghost">See saved jobs</Link>
          </div>
          <ul className="hero-facts">
            <li><strong>3</strong> shapes</li>
            <li><strong>8</strong> stone tiers</li>
            <li><strong>5</strong> edge profiles</li>
          </ul>
        </div>
        <HeroDemo />
      </section>

      <section className="section">
        <div className="section-head reveal">
          <span className="eyebrow">How it works</span>
          <h2 className="section-title">From tape measure to quote in three steps</h2>
        </div>
        <div className="steps">
          {STEPS.map((step, i) => (
            <div key={step.title} className="step reveal" style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
              <span className="step-number">{i + 1}</span>
              <h3>{step.title}</h3>
              <p className="muted">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head reveal">
          <span className="eyebrow">What goes into a price</span>
          <h2 className="section-title">The same formula a shop writes on paper</h2>
        </div>
        <div className="formula reveal">
          <div><strong>Area</strong><span>sq ft × stone tier</span></div>
          <em>+</em>
          <div><strong>Edges</strong><span>finished ft × profile</span></div>
          <em>+</em>
          <div><strong>Cutouts</strong><span>flat fee each</span></div>
          <em>+</em>
          <div><strong>Extras</strong><span>splash, corners, tear-out</span></div>
          <em>=</em>
          <div className="formula-total"><strong>Quote</strong><span>never below the minimum</span></div>
        </div>
      </section>

      <section className="section">
        <div className="features">
          {FEATURES.map((f, i) => (
            <div key={f.title} className="feature reveal" style={{ animationDelay: `${i * 0.08}s` }}>
              <svg viewBox="0 0 24 24" aria-hidden><path d={f.icon} /></svg>
              <h3>{f.title}</h3>
              <p className="muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cta-band reveal">
        <div>
          <h2>Ready to price a kitchen?</h2>
          <p>It takes about a minute. Your jobs are saved so you can come back and adjust.</p>
        </div>
        <Link to="/jobs/new" className="button large light">Start a quote <span aria-hidden>→</span></Link>
      </section>
    </div>
  );
}
