// Facts about a saved job that both the browser and the API need.

/** Where a quote stands. New jobs start as drafts. */
export const JOB_STATUSES = ['draft', 'sent', 'won', 'lost'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const STATUS_LABELS: Record<JobStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  won: 'Won',
  lost: 'Lost',
};

/** The number printed on the PDF, e.g. Q-0007. */
export const quoteNumber = (id: number) => `Q-${String(id).padStart(4, '0')}`;
