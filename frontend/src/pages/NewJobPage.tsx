import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SHAPE_NAMES, newDesign, type ShapeKind } from '../../../shared/design';
import { createJob } from '../api';
import { ShapeIcon } from '../components/Icons';

const SHAPES: { shape: ShapeKind; hint: string }[] = [
  { shape: 'rect', hint: 'Vanity, island or one wall' },
  { shape: 'L', hint: 'Two walls meeting at a corner' },
  { shape: 'U', hint: 'Three walls' },
];

export function NewJobPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [customerName, setCustomerName] = useState('');
  const [shape, setShape] = useState<ShapeKind>('L');

  const save = useMutation({
    mutationFn: createJob,
    onSuccess: (job) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      navigate(`/jobs/${job.id}`);
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ customerName, design: newDesign(shape) });
  };

  return (
    <div className="container narrow">
      <span className="eyebrow">Step 1 of 2</span>
      <h1>New quote</h1>
      <p className="muted">Start with a shape. You'll set the sizes, stone, edges and sinks next.</p>
      {save.error && <p className="errors">{save.error.message}</p>}
      <form className="card form" onSubmit={handleSubmit}>
        <label>
          Customer
          <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="e.g. Rivera kitchen" required autoFocus />
        </label>
        <fieldset className="shape-choices">
          <legend>Shape</legend>
          {SHAPES.map(({ shape: s, hint }) => (
            <button key={s} type="button" className={`shape-choice ${shape === s ? 'active' : ''}`} onClick={() => setShape(s)} aria-pressed={shape === s}>
              <ShapeIcon shape={s} />
              <strong>{SHAPE_NAMES[s]}</strong>
              <span className="muted small">{hint}</span>
            </button>
          ))}
        </fieldset>
        <button type="submit" className="button" disabled={save.isPending}>{save.isPending ? "Creating…" : "Start drawing →"}</button>
      </form>
    </div>
  );
}
