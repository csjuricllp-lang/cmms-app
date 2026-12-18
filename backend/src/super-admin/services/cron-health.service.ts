import { Injectable } from '@nestjs/common';
import { TenancyContext } from '../../common/tenancy.context';

export interface CronJobStatus {
  name: string;
  label: string;
  schedule: string;
  lastRunAt: Date | null;
  lastStatus: 'success' | 'failed' | 'running' | 'never';
  lastError: string | null;
  lastDurationMs: number | null;
}

@Injectable()
export class CronHealthService {
  private registry = new Map<string, CronJobStatus>();
  private runStartTimes = new Map<string, number>();

  private runners = new Map<string, () => Promise<unknown>>();

  /**
   * Jobs register here on start-up. Passing a runner lets the Control Center
   * start the job on demand (Internal tools > Run now).
   */
  register(
    key: string,
    label: string,
    schedule: string,
    runner?: () => Promise<unknown>,
  ) {
    if (runner) this.runners.set(key, runner);
    if (!this.registry.has(key)) {
      this.registry.set(key, {
        name: key,
        label,
        schedule,
        lastRunAt: null,
        lastStatus: 'never',
        lastError: null,
        lastDurationMs: null,
      });
    }
  }

  markRunning(key: string) {
    this.runStartTimes.set(key, Date.now());
    const existing = this.registry.get(key);
    if (existing) {
      existing.lastStatus = 'running';
      existing.lastRunAt = new Date();
    }
  }

  markSuccess(key: string) {
    const start = this.runStartTimes.get(key);
    const entry = this.registry.get(key);
    if (entry) {
      entry.lastStatus = 'success';
      entry.lastRunAt = new Date();
      entry.lastError = null;
      entry.lastDurationMs = start ? Date.now() - start : null;
    }
    this.runStartTimes.delete(key);
  }

  markFailed(key: string, error: string) {
    const start = this.runStartTimes.get(key);
    const entry = this.registry.get(key);
    if (entry) {
      entry.lastStatus = 'failed';
      entry.lastRunAt = new Date();
      entry.lastError = error;
      entry.lastDurationMs = start ? Date.now() - start : null;
    }
    this.runStartTimes.delete(key);
  }

  getAll(): (CronJobStatus & { canRunNow: boolean })[] {
    return Array.from(this.registry.values()).map((job) => ({
      ...job,
      canRunNow: this.runners.has(job.name),
    }));
  }

  /** Runs a registered job now and records the outcome like a scheduled run. */
  async runNow(key: string) {
    const runner = this.runners.get(key);
    if (!runner) return null;
    this.markRunning(key);
    try {
      // Run exactly as the scheduler would: outside the admin's request context.
      await TenancyContext.runOutside(() => runner());
      // Jobs that report their own status already marked success/failure.
      if (this.registry.get(key)?.lastStatus === 'running') this.markSuccess(key);
      return { ok: true, status: this.registry.get(key) };
    } catch (e: any) {
      this.markFailed(key, e?.message || String(e));
      return { ok: false, status: this.registry.get(key), error: e?.message };
    }
  }
}
