import { Injectable, Logger, Inject } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronHealthService } from '../super-admin/services/cron-health.service';

const JOB_KEY = 'sla-escalation';

@Injectable()
export class SLAScheduler {
  private readonly logger = new Logger(SLAScheduler.name);

  constructor(
    private prisma: PrismaService,
    @Inject('BullQueue_notifications') private notifyQueue: any,
    private cronHealth: CronHealthService,
  ) {
    this.cronHealth.register(JOB_KEY, 'SLA Escalation Engine', 'Every hour',
      () => this.checkSLAEscalations(),
    );
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkSLAEscalations() {
    this.cronHealth.markRunning(JOB_KEY);
    this.logger.log('SLA Engine: Processing overdue work orders...');
    const now = new Date();

    try {
      const slaSettingsRows = await this.prisma.setting.findMany({
        where: {
          key: {
            in: ['sla_escalation_enabled', 'sla_breach_notifications_enabled'],
          },
        },
        select: { organizationId: true, key: true, value: true },
      });
      const orgFlags = new Map<string, { escalation: boolean; notify: boolean }>();
      const getFlags = (orgId: string) => {
        if (!orgFlags.has(orgId)) {
          const rows = slaSettingsRows.filter((r) => r.organizationId === orgId);
          const escRow = rows.find((r) => r.key === 'sla_escalation_enabled');
          const notifRow = rows.find((r) => r.key === 'sla_breach_notifications_enabled');
          orgFlags.set(orgId, {
            escalation: escRow ? escRow.value !== 'false' : true,
            notify: notifRow ? notifRow.value !== 'false' : true,
          });
        }
        return orgFlags.get(orgId)!;
      };

      const overdueWO = await this.prisma.workOrder.findMany({
        where: {
          // On Hold = paused (waiting for spares, under observation): not a breach.
          status: { notIn: ['COMPLETED', 'CLOSED', 'ON_HOLD', 'CANCELLED'] },
          resolutionTimeTarget: { lte: now },
          isEscalated: false,
          deletedAt: null,
        },
        include: {
          organization: true,
          assignedTo: { include: { user: true } },
        },
      });

      for (const wo of overdueWO) {
        const flags = getFlags(wo.organizationId);
        if (flags.escalation) {
          await this.escalateWorkOrder(wo, flags.notify);
        }
      }

      const delayedResponseWO = await this.prisma.workOrder.findMany({
        where: {
          status: 'OPEN',
          responseTimeTarget: { lte: now },
          isEscalated: false,
          deletedAt: null,
        },
        include: {
          organization: true,
          assignedTo: { include: { user: true } },
        },
      });

      for (const wo of delayedResponseWO) {
        const flags = getFlags(wo.organizationId);
        if (flags.notify) {
          await this.notifyManagementDelayedResponse(wo);
        }
      }

      this.cronHealth.markSuccess(JOB_KEY);
    } catch (err: any) {
      this.cronHealth.markFailed(JOB_KEY, err?.message || 'Unknown error');
      this.logger.error('SLA Escalation job failed', err);
    }
  }

  private async escalateWorkOrder(wo: any, sendNotifications = true) {
    this.logger.warn(`Escalating Work Order #${wo.id} due to SLA breach.`);

    await this.prisma.workOrder.update({
      where: { id: wo.id },
      data: {
        isEscalated: true,
        escalatedAt: new Date(),
        priority: 'HIGH', // Escalate to HIGH priority
      },
    });

    if (!sendNotifications) return;

    // Queue notifications for manager
    await this.notifyQueue.add('sla-escalation', {
      workOrderId: wo.id,
      organizationId: wo.organizationId,
      originalPriority: wo.priority,
      reason: 'Resolution time target exceeded',
      assignedTo: wo.assignedTo?.user?.name || 'Unassigned',
    });

    // Create an in-app Notification for the assigned user (Reminder)
    if (wo.assignedToId && wo.assignedTo?.user?.id) {
      await this.prisma.notification.create({
        data: {
          type: 'REMINDER',
          title: 'Reminder: Work Order Overdue',
          content: `Work Order #${wo.workOrderNo} - "${wo.title}" is overdue and has been escalated.`,
          userId: wo.assignedTo.user.id,
          organizationId: wo.organizationId,
          metaData: { workOrderId: wo.id },
        },
      });
    }
  }

  private async notifyManagementDelayedResponse(wo: any) {
    this.logger.warn(`Response delay notification for WO #${wo.id}`);

    // Queue notification
    await this.notifyQueue.add('sla-delayed-response', {
      workOrderId: wo.id,
      organizationId: wo.organizationId,
      reason: 'Response time target exceeded',
    });

    // Also, we could update database bit to avoid re-notifying every hour
    // (In real world, we'd have an `slaEscalationLevel` counter)

    // Create an in-app Notification (Reminder)
    if (wo.assignedToId && wo.assignedTo?.user?.id) {
      await this.prisma.notification.create({
        data: {
          type: 'REMINDER',
          title: 'Reminder: Action Required',
          content: `Work Order #${wo.workOrderNo} - "${wo.title}" is still OPEN and requires your attention.`,
          userId: wo.assignedTo.user.id,
          organizationId: wo.organizationId,
          metaData: { workOrderId: wo.id },
        },
      });
    }
  }
}
