import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SHAPE_NAMES } from '../../../shared/design';
import { formatMoney } from '../../../shared/format';
import { buildGeometry } from '../../../shared/geometry';
import { JOB_STATUSES, STATUS_LABELS, type JobStatus } from '../../../shared/jobs';
import { findMaterial } from '../../../shared/priceBook';
import { createJob, deleteJob, getJobs, quotePdfUrl, type Job } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CounterDrawing } from '../components/CounterDrawing';
import { Skeleton } from '../components/Layout';

function JobCardSkeleton() {
  return (
    <div className="card job-card">
      <div className="thumb"><Skeleton style={{ width: '70%', height: 90 }} /></div>
      <div className="job-card-body">
        <Skeleton style={{ width: '60%', height: 14 }} />
        <Skeleton style={{ width: '85%', height: 11 }} />
        <Skeleton style={{ width: '35%', height: 18, marginTop: 8 }} />
      </div>
    </div>
  );
}

export function JobsPage() {
  const { data: jobs, error, isLoading } = useQuery({ queryKey: ['jobs'], queryFn: getJobs });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'all'>('all');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // A copy starts as a fresh draft with the same drawing and notes, then opens in the editor.
  const duplicate = useMutation({
    mutationFn: (job: Job) =>
      createJob({ customerName: `${job.customerName} (copy)`.slice(0, 120), design: job.design, notes: job.notes }),
    onSuccess: (copy) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      navigate(`/jobs/${copy.id}`);
    },
  });
  const [toDelete, setToDelete] = useState<Job | null>(null);
  const remove = useMutation({
    mutationFn: (id: number) => deleteJob(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setToDelete(null);
    },
  });

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (jobs ?? []).filter(
      (j) =>
        (statusFilter === 'all' || j.status === statusFilter) &&
        (!q || j.customerName.toLowerCase().includes(q) || j.notes.toLowerCase().includes(q)),
    );
  }, [jobs, search, statusFilter]);
  const countOf = (status: JobStatus) => (jobs ?? []).filter((j) => j.status === status).length;

  const pipeline = (jobs ?? []).reduce((s, j) => s + j.total, 0);
  const area = (jobs ?? []).reduce((s, j) => s + j.sqFt, 0);

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="eyebrow">Workspace</span>
          <h1>Jobs</h1>
          <p className="muted">Every saved drawing with its latest price. Open one to adjust it.</p>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-card"><span className="muted small">Saved jobs</span><strong>{jobs ? jobs.length : '–'}</strong></div>
        <div className="stat-card"><span className="muted small">Total quoted</span><strong>{jobs ? formatMoney(pipeline) : '–'}</strong></div>
        <div className="stat-card"><span className="muted small">Countertop area</span><strong>{jobs ? `${area.toFixed(0)} sq ft` : '–'}</strong></div>
        <label className="search">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M11 4 A7 7 0 1 1 10.9 4 M16 16 L21 21" /></svg>
          <input placeholder="Search customers and notes" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers and notes" />
        </label>
      </div>

      <div className="segmented status-filter" role="radiogroup" aria-label="Show jobs by status">
        {(['all', ...JOB_STATUSES] as const).map((st) => (
          <button key={st} type="button" role="radio" aria-checked={statusFilter === st}
            className={statusFilter === st ? 'active' : ''} onClick={() => setStatusFilter(st)}>
            {st === 'all' ? 'All' : STATUS_LABELS[st]}
            <span className="count">{st === 'all' ? jobs?.length ?? 0 : countOf(st)}</span>
          </button>
        ))}
      </div>

      {error && <p className="errors">{error.message}</p>}
      {duplicate.error && <p className="errors">Couldn't copy the job: {duplicate.error.message}</p>}

      <div className="job-grid">
        {isLoading && Array.from({ length: 3 }, (_, i) => <JobCardSkeleton key={i} />)}

        {shown.map((job, i) => (
          <div key={job.id} className="job-card-wrap rise" style={{ animationDelay: `${i * 0.06}s` }}>
          <Link to={`/jobs/${job.id}`} className="card job-card">
            <div className="thumb">
              <CounterDrawing design={job.design} geometry={buildGeometry(job.design)} compact />
            </div>
            <div className="job-card-body">
              <div className="job-card-title">
                <strong>{job.customerName}</strong>
                <span className="job-tags">
                  <span className={`status-tag ${job.status}`}>{STATUS_LABELS[job.status]}</span>
                  <span className="tag">{SHAPE_NAMES[job.design.shape]}</span>
                </span>
              </div>
              <span className="muted small">
                {findMaterial(job.design.materialId)?.name ?? job.design.materialId} · {job.sqFt.toFixed(1)} sq ft
              </span>
              <span className="job-card-foot">
                <span className="price-tag">{formatMoney(job.total)}</span>
                <span className="muted small">Updated {new Date(job.updatedAt).toLocaleDateString()}</span>
              </span>
            </div>
          </Link>
          <div className="card-actions">
            <button type="button" className="card-action" title="Make a copy" aria-label={`Make a copy of ${job.customerName}`}
              disabled={duplicate.isPending} onClick={() => duplicate.mutate(job)}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M9 9 H19 V19 H9 Z M5 15 V5 H15" /></svg>
            </button>
            <a href={quotePdfUrl(job.id)} download className="card-action" title="Download customer PDF" aria-label={`Download PDF quote for ${job.customerName}`}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M12 4 V15 M7 10 L12 15 L17 10 M5 19 H19" /></svg>
            </a>
            <button type="button" className="card-action danger" title="Delete job" aria-label={`Delete ${job.customerName}`} onClick={() => setToDelete(job)}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M4 7 H20 M9 7 V4 H15 V7 M6 7 L7 20 H17 L18 7 M10 11 V16 M14 11 V16" /></svg>
            </button>
          </div>
          </div>
        ))}

        {jobs && (
          <Link to="/jobs/new" className="card job-card new-card rise" style={{ animationDelay: `${shown.length * 0.06}s` }}>
            <span className="plus" aria-hidden>+</span>
            <strong>New quote</strong>
            <span className="muted small">Start from a straight, L or U counter</span>
          </Link>
        )}
      </div>

      {jobs && jobs.length > 0 && shown.length === 0 && (
        <p className="muted center">
          No {statusFilter === 'all' ? '' : `${STATUS_LABELS[statusFilter].toLowerCase()} `}jobs{search.trim() ? ` match "${search.trim()}"` : ''}.
        </p>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this job?"
        message={toDelete ? `"${toDelete.customerName}" and its drawing will be removed for good. This can't be undone.` : ''}
        confirmLabel="Delete job"
        busy={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
