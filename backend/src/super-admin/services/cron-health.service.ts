import { Injectable } from '@nestjs/common';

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

  register(key: string, label: string, schedule: string) {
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

  getAll(): CronJobStatus[] {
    return Array.from(this.registry.values());
  }
}
