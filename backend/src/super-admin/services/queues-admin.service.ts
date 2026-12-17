import { Injectable, Inject } from '@nestjs/common';
import { Queue } from 'bullmq';

@Injectable()
export class QueuesAdminService {
  private queues: Map<string, Queue> = new Map();

  constructor(
    @Inject('BullQueue_notifications') private notificationsQueue: Queue,
    @Inject('BullQueue_maintenance') private maintenanceQueue: Queue,
    @Inject('BullQueue_audit') private auditQueue: Queue,
    @Inject('BullQueue_uploads') private uploadsQueue: Queue,
    @Inject('BullQueue_webhooks') private webhooksQueue: Queue,
  ) {
    this.queues.set('notifications', this.notificationsQueue);
    this.queues.set('maintenance', this.maintenanceQueue);
    this.queues.set('audit', this.auditQueue);
    this.queues.set('uploads', this.uploadsQueue);
    this.queues.set('webhooks', this.webhooksQueue);
  }

  async getQueuesStatus() {
    const statuses: any[] = [];
    for (const [name, queue] of this.queues.entries()) {
      if (!queue) {
        statuses.push({
          name,
          waiting: 0,
          active: 0,
          completed: 0,
          failed: 0,
          delayed: 0,
          error: 'Queue not initialized',
        });
        continue;
      }

      try {
        const [waiting, active, completed, failed, delayed] = await Promise.all(
          [
            queue.getWaitingCount(),
            queue.getActiveCount(),
            queue.getCompletedCount(),
            queue.getFailedCount(),
            queue.getDelayedCount(),
          ],
        );

        statuses.push({
          name,
          waiting,
          active,
          completed,
          failed,
          delayed,
        });
      } catch (error: any) {
        statuses.push({
          name,
          waiting: 0,
          active: 0,
          completed: 0,
          failed: 0,
          delayed: 0,
          error: error.message || 'Failed to get queue status',
        });
      }
    }
    return statuses;
  }

  async getFailedJobs(queueName: string, limit: number = 50) {
    const queue = this.queues.get(queueName);
    if (!queue) throw new Error(`Queue ${queueName} not found`);

    const failedJobs = await queue.getFailed(0, limit);
    return failedJobs.map((job) => ({
      id: job.id,
      name: job.name,
      failedReason: job.failedReason,
      timestamp: job.timestamp,
      attemptsMade: job.attemptsMade,
      data: job.data,
    }));
  }

  async retryJob(queueName: string, jobId: string) {
    const queue = this.queues.get(queueName);
    if (!queue) throw new Error(`Queue ${queueName} not found`);

    const job = await queue.getJob(jobId);
    if (!job) throw new Error(`Job ${jobId} not found`);

    await job.retry();
    return { success: true, message: `Job ${jobId} queued for retry` };
  }

  async retryAllFailed(queueName: string) {
    const queue = this.queues.get(queueName);
    if (!queue) throw new Error(`Queue ${queueName} not found`);

    const failedJobs = await queue.getFailed(0, 1000); // Get up to 1000 failed jobs
    await Promise.all(failedJobs.map((job) => job.retry()));
    return {
      success: true,
      message: `Queued ${failedJobs.length} jobs for retry`,
    };
  }

  async clearFailed(queueName: string) {
    const queue = this.queues.get(queueName);
    if (!queue) throw new Error(`Queue ${queueName} not found`);

    await queue.clean(0, 1000, 'failed');
    return { success: true, message: `Cleared failed jobs` };
  }
}
