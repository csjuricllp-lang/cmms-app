import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { WorkOrderLifecycleService } from './work-order-lifecycle.service';
import { AppEvents } from '../events/app-events';
import type { RequestStageChangedPayload } from '../events/app-events';

/** Request stages in which the job is waiting, so its job card is paused. */
const WAITING = ['PARTIALLY_CLOSED', 'UNDER_OBSERVATION'];

/**
 * Keeps a request's job card in step with the request stage:
 * - Partly Resolved (waiting for spares, machine release...) and Under Observation
 *   put the job card On Hold: its timer stops, and it is not flagged overdue or
 *   escalated while it waits.
 * - Under Observation also records when the repair itself was done, so on-time
 *   reports measure the repair, not the watching period.
 * - A new expected date replaces the due date; the first date and every change
 *   (with its reason) are kept.
 * - Back to Allocated (work restarts / fault returned) takes the job card off hold.
 */
@Injectable()
export class RequestJobCardSyncListener {
  private readonly logger = new Logger(RequestJobCardSyncListener.name);

  constructor(
    private prisma: PrismaService,
    private lifecycle: WorkOrderLifecycleService,
  ) {}

  @OnEvent(AppEvents.REQUEST_STAGE_CHANGED)
  async onRequestStageChanged(p: RequestStageChangedPayload) {
    if (!p.workOrderId) return;
    const wo = await this.prisma.workOrder.findFirst({
      where: { id: p.workOrderId, organizationId: p.organizationId, deletedAt: null },
    });
    if (!wo) return;

    const now = new Date();
    const custom: Record<string, any> = { ...((wo.customFields as any) || {}) };
    const data: Record<string, any> = {};
    const reason = String(p.reason || '').trim();
    let statusChange: { from: string; to: string; why: string } | null = null;

    if (WAITING.includes(p.toStage)) {
      const why =
        p.toStage === 'UNDER_OBSERVATION'
          ? 'Under observation'
          : reason || 'Waiting';
      if (wo.status === 'OPEN' || wo.status === 'IN_PROGRESS') {
        try {
          await this.lifecycle.pauseWorkTimer(wo.id, p.userOrgId || wo.assignedToId || '');
        } catch (e: any) {
          this.logger.warn(`Could not stop the timer on job card ${wo.id}: ${e.message}`);
        }
        data.status = 'ON_HOLD';
        statusChange = { from: wo.status, to: 'ON_HOLD', why };
      }
      if (wo.status === 'ON_HOLD' || data.status === 'ON_HOLD') {
        data.onHoldReason = why;
        custom.pausedByRequestStage = p.toStage;
      }
      if (p.toStage === 'UNDER_OBSERVATION' && !custom.repairDoneAt) {
        custom.repairDoneAt = now.toISOString();
      }
    } else if (WAITING.includes(p.fromStage) && p.toStage === 'ALLOCATED') {
      // Work restarts (spares came) or the fault came back during observation.
      if (wo.status === 'ON_HOLD' && custom.pausedByRequestStage) {
        data.status = 'OPEN';
        data.onHoldReason = null;
        statusChange = { from: 'ON_HOLD', to: 'OPEN', why: reason || 'Work restarted' };
      }
      delete custom.pausedByRequestStage;
      if (p.fromStage === 'UNDER_OBSERVATION') delete custom.repairDoneAt;
    }

    if (p.expectedDate) {
      const next = new Date(p.expectedDate);
      const prev = wo.dueDate ? new Date(wo.dueDate) : null;
      if (!isNaN(next.getTime()) && (!prev || Math.abs(next.getTime() - prev.getTime()) > 60_000)) {
        const history = Array.isArray(custom.dueDateHistory) ? [...custom.dueDateHistory] : [];
        history.push({
          previousDueDate: prev ? prev.toISOString() : null,
          newDueDate: next.toISOString(),
          reason: reason || 'New expected date',
          changedAt: now.toISOString(),
          changedBy: p.userOrgId || 'SYSTEM',
        });
        if (!custom.originalDueDate && prev) custom.originalDueDate = prev.toISOString();
        custom.dueDateHistory = history;
        custom.dueDateChangeReason = reason || 'New expected date';
        data.dueDate = next;
      }
    }

    if (Object.keys(data).length === 0 && JSON.stringify(custom) === JSON.stringify(wo.customFields || {})) {
      return;
    }
    data.customFields = custom;
    await this.prisma.workOrder.update({ where: { id: wo.id }, data });

    const changedById = p.userOrgId || wo.assignedToId;
    if (statusChange && changedById) {
      await this.prisma.workOrderStatusHistory
        .create({
          data: {
            organizationId: p.organizationId,
            workOrderId: wo.id,
            fromStatus: statusChange.from,
            toStatus: statusChange.to,
            changedById,
            reason: `Request stage: ${statusChange.why}`,
          } as any,
        })
        .catch((e: any) => this.logger.warn(`Status history not saved: ${e.message}`));
    }
  }
}
