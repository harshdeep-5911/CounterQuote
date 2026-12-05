import type { Design } from '../../shared/design';
import type { JobStatus } from '../../shared/jobs';
import type { PriceBook } from '../../shared/priceBook';

export interface Job {
  id: number;
  customerName: string;
  design: Design;
  status: JobStatus;
  notes: string;
  sqFt: number;
  total: number;
  createdAt: string;
  updatedAt: string;
}

export interface JobInput {
  customerName: string;
  design: Design;
  status?: JobStatus;
  notes?: string;
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const reasons = Array.isArray(problem?.errors) ? problem.errors.join(' ') : '';
    throw new Error(reasons || `Request failed (${response.status})`);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const getJobs = () => request<Job[]>('/api/jobs');
export const getJob = (id: number) => request<Job>(`/api/jobs/${id}`);
export const createJob = (job: JobInput) => request<Job>('/api/jobs', 'POST', job);
export const updateJob = (id: number, job: JobInput) => request<Job>(`/api/jobs/${id}`, 'PUT', job);
export const deleteJob = (id: number) => request<void>(`/api/jobs/${id}`, 'DELETE');
export const quotePdfUrl = (id: number) => `/api/jobs/${id}/quote.pdf`;
export const getPriceBook = () => request<PriceBook & { updatedAt: string | null }>('/api/price-book');
export const savePriceBook = (book: PriceBook) => request<PriceBook & { updatedAt: string | null }>('/api/price-book', 'PUT', book);
