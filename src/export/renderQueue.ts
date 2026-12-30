/**
 * Sequential Offline Render Job Queue
 * Manages immutable job snapshots, progress, stage label, elapsed/ETA,
 * cancel, retry, final size, re-download, and job removal with strict resource cleanup.
 */

export type RenderJobStatus = 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';

export interface RenderJob {
  id: string;
  name: string;
  format: string;
  dimensions: string;
  status: RenderJobStatus;
  stage: string;
  current: number;
  total: number;
  elapsedMs: number;
  etaMs: number | null;
  bytes: number | null;
  error?: string;
  createdAt: number;
  downloadUrl?: string;
  filename: string;
  run: (ctx: {
    signal: AbortSignal;
    progress: (current: number, total: number, stage?: string) => void;
  }) => Promise<Blob>;
}

type Listener = (jobs: RenderJob[]) => void;

export class RenderQueueManager {
  private jobs: RenderJob[] = [];
  private listeners = new Set<Listener>();
  private activeAbort: AbortController | null = null;
  private processing = false;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => this.listeners.delete(fn);
  }

  snapshot(): RenderJob[] {
    return this.jobs.map((j) => ({ ...j }));
  }

  private emit() {
    const snap = this.snapshot();
    for (const fn of this.listeners) fn(snap);
  }

  enqueue(input: {
    name: string;
    format: string;
    dimensions: string;
    filename: string;
    total: number;
    run: RenderJob['run'];
  }): string {
    const id = `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    this.jobs.unshift({
      id,
      name: input.name,
      format: input.format,
      dimensions: input.dimensions,
      status: 'queued',
      stage: 'Queued',
      current: 0,
      total: Math.max(1, input.total),
      elapsedMs: 0,
      etaMs: null,
      bytes: null,
      createdAt: Date.now(),
      filename: input.filename,
      run: input.run,
    });
    this.emit();
    void this.pump();
    return id;
  }

  cancel(id: string): void {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return;
    if (job.status === 'queued') {
      job.status = 'cancelled';
      job.stage = 'Cancelled';
      this.emit();
    } else if (job.status === 'running') {
      this.activeAbort?.abort();
    }
  }

  retry(id: string): void {
    const job = this.jobs.find((j) => j.id === id);
    if (!job || (job.status !== 'failed' && job.status !== 'cancelled')) return;
    job.status = 'queued';
    job.stage = 'Queued';
    job.current = 0;
    job.elapsedMs = 0;
    job.etaMs = null;
    job.error = undefined;
    this.emit();
    void this.pump();
  }

  remove(id: string): void {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return;
    if (job.status === 'running') this.activeAbort?.abort();
    if (job.downloadUrl) {
      URL.revokeObjectURL(job.downloadUrl);
    }
    this.jobs = this.jobs.filter((j) => j.id !== id);
    this.emit();
  }

  download(id: string): void {
    const job = this.jobs.find((j) => j.id === id);
    if (!job?.downloadUrl) return;
    const a = document.createElement('a');
    a.href = job.downloadUrl;
    a.download = job.filename;
    a.click();
  }

  disposeAll(): void {
    this.activeAbort?.abort();
    for (const j of this.jobs) {
      if (j.downloadUrl) URL.revokeObjectURL(j.downloadUrl);
    }
    this.jobs = [];
    this.emit();
  }

  private async pump(): Promise<void> {
    if (this.processing) return;
    this.processing = true;
    try {
      while (true) {
        const next = [...this.jobs].reverse().find((j) => j.status === 'queued');
        if (!next) break;
        const controller = new AbortController();
        this.activeAbort = controller;
        const started = performance.now();
        next.status = 'running';
        next.stage = 'Initializing';
        this.emit();
        try {
          const blob = await next.run({
            signal: controller.signal,
            progress: (current, total, stage) => {
              next.current = current;
              next.total = Math.max(1, total);
              if (stage) next.stage = stage;
              const elapsed = performance.now() - started;
              next.elapsedMs = elapsed;
              next.etaMs = current > 0 ? Math.max(0, (elapsed / current) * (total - current)) : null;
              this.emit();
            },
          });
          if (controller.signal.aborted) {
            next.status = 'cancelled';
            next.stage = 'Cancelled';
          } else {
            next.status = 'completed';
            next.stage = 'Complete';
            next.current = next.total;
            next.elapsedMs = performance.now() - started;
            next.etaMs = 0;
            next.bytes = blob.size;
            if (next.downloadUrl) URL.revokeObjectURL(next.downloadUrl);
            next.downloadUrl = URL.createObjectURL(blob);
            // Auto-trigger download once on completion
            this.download(next.id);
          }
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError' || controller.signal.aborted) {
            next.status = 'cancelled';
            next.stage = 'Cancelled';
          } else {
            next.status = 'failed';
            next.stage = 'Failed';
            next.error = err instanceof Error ? err.message : 'Export failed';
          }
        } finally {
          this.activeAbort = null;
          this.emit();
        }
      }
    } finally {
      this.processing = false;
    }
  }
}

export const renderQueue = new RenderQueueManager();
