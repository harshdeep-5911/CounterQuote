import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MAIN_RUN, RUN_LABELS, SHAPE_NAMES, changeShape, newId,
  type CutoutKind, type Design, type ShapeKind,
} from '../../../shared/design';
import { formatInches, formatMoney } from '../../../shared/format';
import { buildGeometry } from '../../../shared/geometry';
import { JOB_STATUSES, STATUS_LABELS, type JobStatus } from '../../../shared/jobs';
import { layoutCutouts, positionReference } from '../../../shared/layout';
import { findCutout, findEdge, findMaterial } from '../../../shared/priceBook';
import { priceDesign } from '../../../shared/pricing';
import { deleteJob, getJob, quotePdfUrl, updateJob, type Job, type JobInput } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { usePriceBook } from '../usePriceBook';
import { CounterDrawing } from '../components/CounterDrawing';
import { EdgeIcon, ShapeIcon } from '../components/Icons';
import { InchesField } from '../components/InchesField';
import { CutoutIcon } from '../components/CutoutIcon';
import { BacksplashPreview, EdgePreview } from '../components/Previews';
import { QuotePanel } from '../components/QuotePanel';
import { Skeleton, Spinner } from '../components/Layout';
import { StonePattern } from '../components/StonePattern';
import { useAnimatedNumber } from '../useAnimatedNumber';

const SHAPES: ShapeKind[] = ['rect', 'L', 'U'];
const SPLASH_OPTIONS = [
  { height: 0, label: 'None' },
  { height: 4, label: '4" standard' },
  { height: 6, label: '6"' },
  { height: 18, label: 'Full height' },
];

export function JobPage() {
  const id = Number(useParams().id);
  const { data: job, error } = useQuery({ queryKey: ['jobs', id], queryFn: () => getJob(id) });

  if (error) {
    return (
      <div className="container empty-state">
        <h1>Couldn't open this job</h1>
        <p className="muted">{error.message}</p>
        <Link to="/jobs" className="button">Back to jobs</Link>
      </div>
    );
  }
  if (!job) return <EditorSkeleton />;
  return <Editor key={job.id} job={job} />;
}

function Editor({ job }: { job: Job }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toInput = (j: Job): JobInput => ({ customerName: j.customerName, design: j.design, status: j.status, notes: j.notes });
  const [saved, setSaved] = useState<JobInput>(toInput(job));
  const [draft, setDraft] = useState<JobInput>(saved);
  const { design } = draft;

  const geometry = useMemo(() => buildGeometry(design), [design]);
  const { book } = usePriceBook();
  const quote = useMemo(() => priceDesign(design, book), [design, book]);
  const placements = useMemo(() => layoutCutouts(design, geometry), [design, geometry]);
  const material = findMaterial(design.materialId, book) ?? book.materials[0];
  const edge = findEdge(design.edgeProfile, book) ?? book.edges[0];
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  // Don't lose a drawing by closing the tab.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useMutation({
    mutationFn: () => updateJob(job.id, draft),
    onSuccess: (updated) => {
      setSaved(toInput(updated));
      queryClient.setQueryData(['jobs', job.id], updated);
      queryClient.invalidateQueries({ queryKey: ['jobs'], exact: true });
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteJob(job.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      navigate('/jobs');
    },
  });

  const shownTotal = useAnimatedNumber(quote.total);
  const [toast, setToast] = useState(false);
  useEffect(() => {
    if (!save.isSuccess) return;
    setToast(true);
    const timer = setTimeout(() => setToast(false), 2200);
    return () => clearTimeout(timer);
  }, [save.isSuccess, save.submittedAt]);

  const canSave = dirty && !save.isPending && !!draft.customerName.trim() && quote.errors.length === 0;

  // The PDF is built from the saved job, so save any changes first.
  const downloadPdf = async () => {
    if (dirty) {
      if (!canSave) return;
      await save.mutateAsync();
    }
    const link = document.createElement('a');
    link.href = quotePdfUrl(job.id);
    link.download = '';
    link.click();
  };
  // Ctrl+S / Cmd+S saves, like any editor.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canSave) save.mutate();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canSave, save]);

  const setDesign = (change: (d: Design) => Design) => setDraft((prev) => ({ ...prev, design: change(prev.design) }));
  const patch = (fields: Partial<Design>) => setDesign((d) => ({ ...d, ...fields }));

  // Read the current flags from the latest design (not this render's geometry), so quick clicks all count.
  const toggleWall = (i: number) => setDesign((d) => {
    const walls = buildGeometry(d).edges.map((e) => e.isWall);
    walls[i] = !walls[i];
    return { ...d, walls };
  });
  const toggleCorner = (i: number) => setDesign((d) => {
    const roundedCorners = buildGeometry(d).corners.map((c) => c.rounded);
    roundedCorners[i] = !roundedCorners[i];
    return { ...d, roundedCorners };
  });
  const setRun = (i: number, field: 'length' | 'depth', value: number) =>
    setDesign((d) => ({ ...d, runs: d.runs.map((r, j) => (j === i ? { ...r, [field]: value } : r)) }));

  const addCutout = (kind: CutoutKind) => setDesign((d) => ({
    ...d,
    cutouts: [...d.cutouts, { id: newId(), kind, run: kind === 'cooktop' && d.shape !== 'rect' ? 0 : MAIN_RUN[d.shape], faucetHoles: findCutout(kind)!.takesFaucetHoles ? 1 : 0 }],
  }));
  const updateCutout = (cutoutId: string, fields: Partial<Design['cutouts'][number]>) =>
    setDesign((d) => ({ ...d, cutouts: d.cutouts.map((c) => (c.id === cutoutId ? { ...c, ...fields } : c)) }));
  const removeCutout = (cutoutId: string) => setDesign((d) => ({ ...d, cutouts: d.cutouts.filter((c) => c.id !== cutoutId) }));

  const runLabels = RUN_LABELS[design.shape];

  return (
    <div className="container editor-page">
      <div className="editor-bar">
        <Link to="/jobs" className="back no-print" aria-label="Back to jobs">←</Link>
        <input
          className="customer-input"
          value={draft.customerName}
          onChange={(e) => setDraft((prev) => ({ ...prev, customerName: e.target.value }))}
          aria-label="Customer name"
          placeholder="Customer name"
        />
        <select className={`status-select ${draft.status}`} value={draft.status}
          onChange={(e) => setDraft((prev) => ({ ...prev, status: e.target.value as JobStatus }))} aria-label="Quote status">
          {JOB_STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABELS[st]}</option>)}
        </select>
        <div className="bar-total">
          <span className="muted small">Estimate</span>
          <strong>{quote.errors.length ? '—' : formatMoney(shownTotal)}</strong>
        </div>
        <div className="save-area no-print">
          <span className={`save-state ${dirty ? 'dirty' : ''}`}>
            {save.isPending ? <Spinner label="Saving" /> : dirty ? '● Unsaved changes' : '✓ All changes saved'}
          </span>
          <button type="button" className="button ghost" onClick={downloadPdf} disabled={quote.errors.length > 0 || save.isPending}
            title={dirty ? 'Saves your changes, then downloads the customer PDF' : 'Download the customer PDF'}>
            <svg viewBox="0 0 24 24" className="btn-icon" aria-hidden><path d="M12 4 V15 M7 10 L12 15 L17 10 M5 19 H19" /></svg>
            PDF
          </button>
          <button className="button" onClick={() => save.mutate()} disabled={!canSave} title="Save (Ctrl+S)">
            Save quote
          </button>
        </div>
      </div>
      {save.error && <p className="errors">{save.error.message}</p>}

      <div className="editor">
        <div className="editor-main">
          <section className="card drawing-card">
            <div className="drawing-toolbar">
              <div className="segmented" role="radiogroup" aria-label="Shape">
                {SHAPES.map((shape) => (
                  <button key={shape} type="button" role="radio" aria-checked={design.shape === shape}
                    className={design.shape === shape ? 'active' : ''}
                    onClick={() => design.shape !== shape && setDesign((d) => changeShape(d, shape))}>
                    <ShapeIcon shape={shape} /> {SHAPE_NAMES[shape]}
                  </button>
                ))}
              </div>
              <div className="stats">
                <span><strong>{quote.stats.countertopSqFt.toFixed(1)}</strong> sq ft</span>
                <span><strong>{quote.stats.finishedEdgeFt.toFixed(1)}</strong> ft edge</span>
                <span><strong>{quote.stats.estimatedSeams}</strong> seam{quote.stats.estimatedSeams === 1 ? '' : 's'}</span>
              </div>
            </div>

            <CounterDrawing design={design} geometry={geometry} onToggleWall={toggleWall} onToggleCorner={toggleCorner}
              onMoveCutout={(id, position) => updateCutout(id, { position })} />

            <div className="legend no-print">
              <span><i className="key wall" /> Wall: click an edge to switch</span>
              <span><i className="key finished" /> Finished edge (priced per foot)</span>
              <span><i className="key corner" /> Click a dot to round that corner</span>
              <span><i className="key seam" /> Likely seam</span>
              <span><i className="key move" /> Drag a sink or cooktop to move it</span>
            </div>
          </section>

          <div className="options no-print">
          <section className="card">
            <h2>Measurements</h2>
            <p className="muted small">Along the wall, from the corner to the end. Depth is wall to front edge (25½" standard). You can type fractions, e.g. 25 1/2.</p>
            {design.runs.map((run, i) => (
              <div className="run-row" key={`${design.shape}-${i}`}>
                <span className="run-name">{runLabels[i]}</span>
                <InchesField label="Length" value={run.length} onChange={(v) => setRun(i, 'length', v)} />
                <InchesField label="Depth" value={run.depth} onChange={(v) => setRun(i, 'depth', v)} />
              </div>
            ))}
          </section>

          <section className="card">
            <h2>Material</h2>
            <div className="swatches">
              {book.materials.map((m) => (
                <button key={m.id} type="button" className={`swatch ${design.materialId === m.id ? 'active' : ''}`} onClick={() => patch({ materialId: m.id })} title={m.note} aria-label={`${m.name}, ${formatMoney(m.pricePerSqFt)} per sq ft`} aria-pressed={design.materialId === m.id}>
                  <svg viewBox="0 0 48 48" aria-hidden>
                    <defs><StonePattern id={`sw-${m.id}`} material={m} /></defs>
                    <rect width="48" height="48" fill={`url(#sw-${m.id})`} />
                  </svg>
                  <span className="swatch-name">{m.name}</span>
                  <span className="muted small">{formatMoney(m.pricePerSqFt)}/sq ft</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>Edge profile</h2>
            <EdgePreview profile={design.edgeProfile} profileName={edge.name} material={material} pricePerFt={edge.pricePerFt} finishedFt={quote.stats.finishedEdgeFt} />
            <div className="option-list">
              {book.edges.map((e) => (
                <button key={e.id} type="button" className={`option ${design.edgeProfile === e.id ? 'active' : ''}`} onClick={() => patch({ edgeProfile: e.id })}>
                  <EdgeIcon profile={e.id} />
                  <span>{e.name}<span className="muted small block">{e.note}</span></span>
                  <span className="price">{e.pricePerFt ? `+${formatMoney(e.pricePerFt)}/ft` : 'Included'}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card cutouts-card">
            <h2>Sinks &amp; cutouts</h2>
            <p className="muted small">Click one to add it. Then drag it in the drawing to move it along its run.</p>
            <div className="cutout-picker">
              {book.cutouts.map((t) => (
                <button key={t.kind} type="button" className="cutout-tile" onClick={() => addCutout(t.kind)} title={t.description}>
                  <CutoutIcon kind={t.kind} />
                  <span className="tile-head">
                    <span className="tile-name">{t.name}</span>
                    <span className="tile-price">{formatMoney(t.price)}</span>
                  </span>
                  <span className="tile-desc">{t.description}</span>
                </button>
              ))}
            </div>

            <h3 className="sub-head">On this counter <span className="count">{design.cutouts.length}</span></h3>
            {design.cutouts.length === 0 && <p className="muted small empty-note">Nothing yet. Add a sink above.</p>}
            {design.cutouts.map((c) => {
              const type = findCutout(c.kind)!;
              const placed = placements.find((p) => p.cutout.id === c.id);
              return (
                <div className="cutout-item" key={c.id}>
                  <CutoutIcon kind={c.kind} />
                  <div className="cutout-body">
                    <div className="cutout-row">
                      <strong className="cutout-name">{type.name}</strong>
                      {runLabels.length > 1 && (
                        <select value={c.run} onChange={(e) => updateCutout(c.id, { run: Number(e.target.value), position: undefined })} aria-label="Which run">
                          {runLabels.map((label, i) => <option key={label} value={i}>{label} run</option>)}
                        </select>
                      )}
                      <button type="button" className="icon-button" onClick={() => removeCutout(c.id)} aria-label={`Remove ${type.name}`}>✕</button>
                    </div>
                    <div className="cutout-meta">
                      {type.takesFaucetHoles && (
                        <div className="stepper" title="Holes behind the sink for the faucet, soap dispenser or sprayer">
                          <button type="button" onClick={() => updateCutout(c.id, { faucetHoles: Math.max(0, c.faucetHoles - 1) })} aria-label="Fewer faucet holes">−</button>
                          <span>{c.faucetHoles} faucet hole{c.faucetHoles === 1 ? '' : 's'}</span>
                          <button type="button" onClick={() => updateCutout(c.id, { faucetHoles: Math.min(5, c.faucetHoles + 1) })} aria-label="More faucet holes">+</button>
                        </div>
                      )}
                      {placed && (
                        <span className="position muted small">
                          Centre {formatInches(placed.center)} from {positionReference(placed.region, design.shape)}
                          {c.position !== undefined && (
                            <button type="button" className="text-button" onClick={() => updateCutout(c.id, { position: undefined })}>Reset</button>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          <section className="card">
            <h2>Backsplash</h2>
            <p className="muted small">A strip of the same stone standing on the wall behind the counter. Priced by area, like the counter.</p>
            <BacksplashPreview height={design.backsplashHeight} material={material} />
            <div className="segmented small-seg">
              {SPLASH_OPTIONS.map((o) => (
                <button key={o.height} type="button" className={design.backsplashHeight === o.height ? 'active' : ''} onClick={() => patch({ backsplashHeight: o.height })}>
                  {o.label}
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>Extras</h2>
            <label className="check">
              <input type="checkbox" checked={design.tearOut} onChange={(e) => patch({ tearOut: e.target.checked })} />
              Remove and haul away old countertops ({formatMoney(book.tearOutPerSqFt)}/sq ft)
            </label>
          </section>

          <section className="card">
            <h2>Notes</h2>
            <p className="muted small">For the shop only; they don't appear on the customer's PDF.</p>
            <textarea className="notes" rows={4} maxLength={2000} value={draft.notes}
              onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
              aria-label="Notes" placeholder="e.g. Install after the 15th. Customer may switch to marble." />
          </section>

          </div>
        </div>

        <aside className="editor-quote">
          <QuotePanel quote={quote} />
          <button type="button" className="link-danger no-print" onClick={() => setConfirmDelete(true)}>
            Delete job
          </button>
        </aside>
      </div>
      <div className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">✓ Quote saved</div>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this job?"
        message={`"${job.customerName}" and its drawing will be removed for good. This can't be undone.`}
        confirmLabel="Delete job"
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div className="container editor-page" aria-busy="true">
      <div className="editor-bar">
        <Skeleton style={{ width: 260, height: 28 }} />
        <span style={{ flex: 1 }} />
        <Skeleton style={{ width: 120, height: 36 }} />
      </div>
      <div className="editor">
        <div className="card"><Skeleton style={{ width: '100%', height: 420 }} /></div>
        <div>
          {[150, 260, 220].map((h) => <div key={h} className="card"><Skeleton style={{ width: '100%', height: h }} /></div>)}
        </div>
      </div>
    </div>
  );
}
