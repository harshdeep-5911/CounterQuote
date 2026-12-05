import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import type { CutoutKind, EdgeProfileId } from '../../../shared/design';
import { formatMoney } from '../../../shared/format';
import { PRICE_BOOK, type Material, type PriceBook, type ShopDetails } from '../../../shared/priceBook';
import { savePriceBook } from '../api';
import { CutoutIcon } from '../components/CutoutIcon';
import { EdgeIcon } from '../components/Icons';
import { Logo, Skeleton } from '../components/Layout';
import { StonePattern } from '../components/StonePattern';
import { usePriceBook } from '../usePriceBook';

// Every rate behind a quote, grouped the way a shop thinks about them, with
// an edit mode. Saving goes to the database and re-prices the saved jobs.

const FAMILIES: { title: string; note: string; families: Material['family'][] }[] = [
  { title: 'Granite', note: 'Natural stone, priced in levels by rarity', families: ['Granite'] },
  { title: 'Quartz', note: 'Engineered stone, priced in groups by pattern', families: ['Quartz'] },
  { title: 'Marble & quartzite', note: 'Premium natural stone with soft veining', families: ['Marble', 'Quartzite'] },
];

const range = (values: number[]) => {
  const lo = Math.min(...values), hi = Math.max(...values);
  return lo === hi ? formatMoney(lo) : `${formatMoney(lo)}–${formatMoney(hi)}`;
};
const isValidPrice = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100000;

function PriceField({ value, unit, editing, onChange, label }: { value: number; unit?: string; editing: boolean; onChange: (n: number) => void; label: string }) {
  if (!editing) {
    return <span className="pb-price">{value === 0 ? 'Included' : formatMoney(value)}{unit && value !== 0 && <small>{unit}</small>}</span>;
  }
  return (
    <label className={`price-input ${isValidPrice(value) ? '' : 'invalid'}`}>
      <em>$</em>
      <input type="number" min={0} step={1} value={Number.isNaN(value) ? '' : value} aria-label={label}
        onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} />
      {unit && <small>{unit}</small>}
    </label>
  );
}

export function PriceBookPage() {
  const queryClient = useQueryClient();
  const { book, updatedAt, isLoading } = usePriceBook();
  const [draft, setDraft] = useState<PriceBook | null>(null);
  const [toast, setToast] = useState('');
  const editing = draft !== null;
  const view = draft ?? book;

  const save = useMutation({
    mutationFn: savePriceBook,
    onSuccess: (saved) => {
      queryClient.setQueryData(['price-book'], saved);
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setDraft(null);
      setToast('✓ Prices saved. Saved jobs were re-priced.');
    },
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const changed = editing && JSON.stringify(draft) !== JSON.stringify(book);
  const prices = editing
    ? [...draft.materials.map((m) => m.pricePerSqFt), ...draft.edges.map((e) => e.pricePerFt), ...draft.cutouts.map((c) => c.price),
       draft.faucetHole, draft.radiusCorner, draft.tearOutPerSqFt, draft.minimumJob]
    : [];
  const valid = prices.every(isValidPrice) && (!editing || draft.shop.name.trim().length > 0) && (!editing || draft.shop.quoteValidDays >= 1);

  const set = (change: (b: PriceBook) => PriceBook) => setDraft((d) => (d ? change(d) : d));
  const setMaterial = (id: string, v: number) => set((b) => ({ ...b, materials: b.materials.map((m) => (m.id === id ? { ...m, pricePerSqFt: v } : m)) }));
  const setEdge = (id: EdgeProfileId, v: number) => set((b) => ({ ...b, edges: b.edges.map((e) => (e.id === id ? { ...e, pricePerFt: v } : e)) }));
  const setCutout = (kind: CutoutKind, v: number) => set((b) => ({ ...b, cutouts: b.cutouts.map((c) => (c.kind === kind ? { ...c, price: v } : c)) }));
  const setShop = (field: keyof ShopDetails, v: string | number) => set((b) => ({ ...b, shop: { ...b.shop, [field]: v } }));

  // Sorted the way a customer shops: cheapest first within each group.
  const families = useMemo(() => FAMILIES.map((group) => ({
    ...group,
    items: view.materials.filter((m) => group.families.includes(m.family)).sort((a, b) => a.pricePerSqFt - b.pricePerSqFt),
  })).filter((g) => g.items.length), [view.materials]);
  const sinks = view.cutouts.filter((c) => c.takesFaucetHoles).sort((a, b) => a.price - b.price);
  const others = view.cutouts.filter((c) => !c.takesFaucetHoles).sort((a, b) => a.price - b.price);

  if (isLoading) {
    return (
      <div className="container">
        <Skeleton style={{ width: 240, height: 34, marginBottom: 20 }} />
        <div className="pb-summary">{[0, 1, 2, 3].map((i) => <div key={i} className="stat-card"><Skeleton style={{ height: 40 }} /></div>)}</div>
      </div>
    );
  }

  return (
    <div className={`container price-book ${editing ? 'is-editing' : ''}`}>
      <div className="page-head">
        <div>
          <span className="eyebrow">Rates</span>
          <h1>Price book</h1>
          <p className="muted">
            Every rate a quote is built from. {updatedAt ? `Last changed ${new Date(updatedAt).toLocaleDateString()}.` : 'These are the sample starting rates.'}
          </p>
        </div>
        <div className="pb-actions">
          {!editing && <button type="button" className="button" onClick={() => setDraft(structuredClone(book))}>Edit prices</button>}
          {editing && (
            <>
              <button type="button" className="text-button" onClick={() => setDraft({ ...structuredClone(PRICE_BOOK), shop: draft.shop })}>Reset to sample rates</button>
              <button type="button" className="button ghost" onClick={() => setDraft(null)} disabled={save.isPending}>Cancel</button>
              <button type="button" className="button" onClick={() => save.mutate(draft)} disabled={!changed || !valid || save.isPending}>
                {save.isPending ? 'Saving…' : 'Save changes'}
              </button>
            </>
          )}
        </div>
      </div>

      {editing && (
        <div className="pb-banner">
          <strong>Editing prices.</strong> Saving updates the price of every saved job, and every PDF from now on.
          {!valid && <span className="pb-invalid"> Some prices are empty or negative.</span>}
        </div>
      )}
      {save.error && <p className="errors">{save.error.message}</p>}

      <div className="pb-summary">
        <div className="stat-card"><span className="muted small">Stone, per sq ft</span><strong>{range(view.materials.map((m) => m.pricePerSqFt))}</strong></div>
        <div className="stat-card"><span className="muted small">Edge upgrades, per ft</span><strong>{range(view.edges.filter((e) => e.pricePerFt > 0).map((e) => e.pricePerFt))}</strong></div>
        <div className="stat-card"><span className="muted small">Cutouts, each</span><strong>{range(view.cutouts.map((c) => c.price))}</strong></div>
        <div className="stat-card"><span className="muted small">Minimum job</span><strong>{formatMoney(view.minimumJob)}</strong></div>
      </div>

      <section className="pb-section">
        <div className="pb-section-head">
          <h2>Stone</h2>
          <p className="muted small">Installed price per square foot: slab, fabrication, templating and install together.</p>
        </div>
        {families.map(({ title, note, items }) => (
          <div key={title} className="pb-family">
            <h3>{title} <span className="muted small">{note}</span></h3>
            <div className="pb-grid">
              {items.map((m) => (
                <div key={m.id} className="pb-card material-card">
                  <svg viewBox="0 0 160 70" className="pb-stone" aria-hidden preserveAspectRatio="xMidYMid slice">
                    <defs><StonePattern id={`pb-${m.id}`} material={m} size={60} /></defs>
                    <rect width="160" height="70" fill={`url(#pb-${m.id})`} />
                  </svg>
                  <div className="pb-card-body">
                    <strong>{m.name}</strong>
                    <span className="muted small">{m.note}</span>
                    <PriceField value={m.pricePerSqFt} unit="/sq ft" editing={editing} label={`${m.name} price per sq ft`} onChange={(v) => setMaterial(m.id, v)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="pb-section">
        <div className="pb-section-head">
          <h2>Edge profiles</h2>
          <p className="muted small">Charged per linear foot of exposed edge. Edges against a wall aren't charged.</p>
        </div>
        <div className="pb-grid edges">
          {view.edges.map((e) => (
            <div key={e.id} className="pb-card row-card">
              <EdgeIcon profile={e.id} />
              <div className="pb-card-body">
                <strong>{e.name}</strong>
                <span className="muted small">{e.note}</span>
              </div>
              <PriceField value={e.pricePerFt} unit="/ft" editing={editing} label={`${e.name} price per foot`} onChange={(v) => setEdge(e.id, v)} />
            </div>
          ))}
        </div>
      </section>

      <section className="pb-section">
        <div className="pb-section-head">
          <h2>Sinks &amp; cutouts</h2>
          <p className="muted small">A flat fee for each hole cut and finished in the stone.</p>
        </div>
        <div className="pb-grid">
          {[...sinks, ...others].map((c) => (
            <div key={c.kind} className="pb-card cutout-card">
              <CutoutIcon kind={c.kind} />
              <div className="pb-card-body">
                <strong>{c.name}</strong>
                <span className="muted small">{c.description}</span>
                <PriceField value={c.price} editing={editing} label={`${c.name} price`} onChange={(v) => setCutout(c.kind, v)} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="pb-section two-col">
        <div>
          <div className="pb-section-head">
            <h2>Extras &amp; rules</h2>
            <p className="muted small">Small add-ons, and the smallest job the shop takes.</p>
          </div>
          <div className="pb-list card">
            {([
              ['Faucet hole', 'Each hole drilled behind a sink', view.faucetHole, 'faucetHole', ' each'],
              ['Radius corner', 'Each rounded outside corner', view.radiusCorner, 'radiusCorner', ' each'],
              ['Remove old countertops', 'Tear-out and haul-away', view.tearOutPerSqFt, 'tearOutPerSqFt', '/sq ft'],
              ['Minimum job', 'Smaller quotes are rounded up to this', view.minimumJob, 'minimumJob', ''],
            ] as const).map(([name, note, value, key, unit]) => (
              <div key={key} className="pb-list-row">
                <div><strong>{name}</strong><span className="muted small block">{note}</span></div>
                <PriceField value={value} unit={unit} editing={editing} label={name} onChange={(v) => set((b) => ({ ...b, [key]: v }))} />
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="pb-section-head">
            <h2>Shop details</h2>
            <p className="muted small">Printed on every customer PDF.</p>
          </div>
          {editing ? (
            <div className="card pb-shop-form">
              <label>Shop name<input value={view.shop.name} onChange={(e) => setShop('name', e.target.value)} /></label>
              <label>Phone<input value={view.shop.phone} onChange={(e) => setShop('phone', e.target.value)} /></label>
              <label>Email<input value={view.shop.email} onChange={(e) => setShop('email', e.target.value)} /></label>
              <label>Address<input value={view.shop.address} onChange={(e) => setShop('address', e.target.value)} /></label>
              <label>Quotes valid for (days)
                <input type="number" min={1} max={365} value={view.shop.quoteValidDays} onChange={(e) => setShop('quoteValidDays', Number(e.target.value))} />
              </label>
            </div>
          ) : (
            <div className="card letterhead">
              <Logo />
              <div>
                <strong>{view.shop.name}</strong>
                <span className="muted small block">{view.shop.address}</span>
                <span className="muted small block">{[view.shop.phone, view.shop.email].filter(Boolean).join(' · ')}</span>
                <span className="tag">Quotes valid {view.shop.quoteValidDays} days</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
