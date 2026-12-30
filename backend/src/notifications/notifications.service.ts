import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsGateway } from './notifications.gateway';
import { MailService } from '../mail/mail.service';
import { PushNotificationService } from './push-notification.service';
import { CronHealthService } from '../super-admin/services/cron-health.service';

const JOB_KEY = 'overdue-wo-alerts';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => NotificationsGateway))
    private readonly gateway: NotificationsGateway,
    private readonly mailService: MailService,
    private readonly pushService: PushNotificationService,
    private readonly cronHealth: CronHealthService,
  ) {
    this.cronHealth.register(JOB_KEY, 'Overdue WO Alerts', 'Daily at 8 AM',
      () => this.checkOverdueWorkOrders(),
    );
  }

  // Every morning at 8:00 AM India time (the server clock is UTC)
  @Cron('0 8 * * *', { timeZone: 'Asia/Kolkata' })
  async checkOverdueWorkOrders() {
    this.cronHealth.markRunning(JOB_KEY);
    this.logger.log('Running @Cron to check for overdue work orders...');

    // Find all OPEN or IN_PROGRESS work orders where dueDate < NOW
    const overdueWorkOrders = await this.prisma.workOrder.findMany({
      where: {
        status: { in: ['OPEN', 'IN_PROGRESS'] },
        dueDate: { lt: new Date() },
        deletedAt: null,
      },
      include: {
        assignedTo: { include: { user: true } },
      },
    });

    for (const wo of overdueWorkOrders) {
      this.logger.warn(`Work Order ${wo.id} (${wo.title}) is OVERDUE!`);

      // Emit real-time push notification if user is online
      if (wo.assignedToId) {
        this.gateway.notifyOverdueAlert(wo.assignedToId, wo);

        // Bell entry, so it is seen even if the person was offline
        await this.create({
          type: 'WORK_ORDER_OVERDUE',
          title: 'Job card overdue',
          content: `Job card #${wo.workOrderNo || wo.id.substring(0, 8)}: "${wo.title}" is past its due date.`,
          userId: wo.assignedToId,
          organizationId: wo.organizationId,
          metaData: { workOrderId: wo.id },
        }).catch(() => {});

        // Native PWA Push Notification
        await this.pushService.sendNotification(
          wo.assignedToId,
          '⚠️ Job card overdue',
          `Work Order #${wo.workOrderNo || wo.id.substring(0, 8)} is past due. Action required.`,
          `/work-orders/${wo.id}`,
        );

        if (wo.assignedTo?.user?.email) {
          await this.mailService
            .sendWorkOrderNotification(
              wo.assignedTo.user.email,
              'OVERDUE Work Order Alert',
              `Work order #${wo.workOrderNo}: "${wo.title}" is now overdue. Please update the status.`,
              `/work-orders/${wo.id}`,
            )
            .catch(() => {});
        }
      }
    }
  }

  // Run at midnight on the 1st of every month
  @Cron('0 0 1 * *')
  async resetMonthlyWhatsAppQuotas() {
    this.logger.log(
      'Running @Cron to reset WhatsApp monthly quotas for all organizations...',
    );
    try {
      const result = await this.prisma.organization.updateMany({
        where: { whatsappUsedThisMonth: { gt: 0 } },
        data: { whatsappUsedThisMonth: 0 },
      });
      this.logger.log(
        `Successfully reset WhatsApp quotas for ${result.count} organizations.`,
      );
    } catch (err) {
      this.logger.error('Failed to reset WhatsApp quotas:', err);
    }
  }

  // Hook these inside WorkOrdersService instead of duplicating logic
  async notifyAssignment(workOrder: any) {
    if (!workOrder.assignedToId) return;

    // 1. Create persistent in-app notification
    const notification = await this.prisma.notification.create({
      data: {
        type: 'WORK_ORDER_ASSIGNED',
        title: 'New job card assigned',
        content: `You have been assigned to Work Order #${workOrder.workOrderNo || workOrder.id.substring(0, 8)}: "${workOrder.title}"`,
        userId: workOrder.assignedToId,
        organizationId: workOrder.organizationId,
        metaData: { workOrderId: workOrder.id },
      },
    });

    // 2. Emit real-time WebSocket events
    // One for the global alert popup
    this.gateway.notifyWorkOrderAssignment(workOrder.assignedToId, workOrder);
    // One for the bell icon/intelligence hub
    this.gateway.notifyNotification(workOrder.assignedToId, notification);

    // Native PWA Push Notification - Fire and forget
    this.pushService
      .sendNotification(
        workOrder.assignedToId,
        'New job card assigned',
        `You have been assigned to: ${workOrder.title}`,
        `/work-orders/${workOrder.id}`,
      )
      .catch((err) => this.logger.error(`Push error: ${err.message}`));

    // 3. Send Email Notification (Mocked)
    const assignee = await this.prisma.userOrganization.findUnique({
      where: { id: workOrder.assignedToId },
      include: { user: true },
    });

    if (assignee?.user?.email) {
      this.mailService
        .sendWorkOrderNotification(
          assignee.user.email,
          'Job card assigned',
          `You have been assigned a new job card: "${workOrder.title}". Priority: ${workOrder.priority}.`,
          `/work-orders/${workOrder.id}`,
        )
        .catch((err) =>
          this.logger.error(`Failed to send assignment email: ${err.message}`),
        );
    }

    this.logger.log(
      `Assignment notification dispatched for user: ${workOrder.assignedToId}`,
    );
  }

  async notifyReschedule(workOrder: any, newStartDate: Date | string) {
    if (!workOrder.assignedToId) return;

    const dateObj = new Date(newStartDate);
    const timeFormatted = !isNaN(dateObj.getTime())
      ? new Intl.DateTimeFormat('en-US', {
          hour: 'numeric',
          minute: 'numeric',
          hour12: true,
          month: 'short',
          day: 'numeric',
        }).format(dateObj)
      : String(newStartDate);

    // 1. Create in-app notification
    const notification = await this.prisma.notification.create({
      data: {
        type: 'WORK_ORDER_RESCHEDULED',
        title: '⏰ Schedule Updated',
        content: `Work Order #${workOrder.workOrderNo || workOrder.id.substring(0, 8)} ("${workOrder.title}") has been rescheduled to ${timeFormatted}.`,
        userId: workOrder.assignedToId,
        organizationId: workOrder.organizationId,
        metaData: { workOrderId: workOrder.id, newStartDate },
      },
    });

    // 2. Real-time WebSocket events
    this.gateway.notifyNotification(workOrder.assignedToId, notification);
    this.gateway.notifyWorkOrderAssignment(workOrder.assignedToId, {
      id: workOrder.id,
      status: workOrder.status,
      title: `[RESCHEDULED] ${workOrder.title} (${timeFormatted})`,
    });

    // 3. Web Push / PWA notification
    this.pushService
      .sendNotification(
        workOrder.assignedToId,
        '⏰ Schedule Updated',
        `Work Order #${workOrder.workOrderNo || ''} was rescheduled to ${timeFormatted}`,
        `/work-orders/${workOrder.id}`,
      )
      .catch((err) => this.logger.error(`Push error: ${err.message}`));

    // 4. Email Notification
    const assignee = await this.prisma.userOrganization.findUnique({
      where: { id: workOrder.assignedToId },
      include: { user: true },
    });

    if (assignee?.user?.email) {
      this.mailService
        .sendWorkOrderNotification(
          assignee.user.email,
          'Schedule Updated',
          `Engineer, Work Order #${workOrder.workOrderNo || ''} ("${workOrder.title}") has been rescheduled to ${timeFormatted}.`,
          `/work-orders/${workOrder.id}`,
        )
        .catch((err) =>
          this.logger.error(`Failed to send reschedule email: ${err.message}`),
        );
    }

    this.logger.log(
      `Reschedule notification dispatched for user: ${workOrder.assignedToId} (new time: ${timeFormatted})`,
    );
  }

  async notifyLowStock(part: any) {
    this.gateway.server.emit('low_stock', part);
    this.logger.warn(
      `Dispatching Low Stock Alert for Part: ${part.name} (Qty: ${part.quantity} <= Min: ${part.minQuantity})`,
    );

    if (!part.organizationId) return;

    try {
      // Find managers and admins in the same organization
      const managers = await this.prisma.userOrganization.findMany({
        where: {
          organizationId: part.organizationId,
          role: {
            name: {
              in: [
                'ADMINISTRATOR',
                'OWNER',
                'MANAGER',
                'ADMIN',
                'LIMITED ADMINISTRATOR',
                'MAINTENANCE MANAGER',
                'Administrator',
                'Owner',
                'Manager',
                'Admin',
                'Limited Administrator',
                'Maintenance Manager',
                'administrator',
                'owner',
                'manager',
                'admin',
                'limited administrator',
                'maintenance manager',
              ],
            },
          },
        },
        include: { user: true },
      });

      for (const manager of managers) {
        // 1. Create persistent database notification
        const notification = await this.prisma.notification.create({
          data: {
            type: 'LOW_STOCK',
            title: 'Low Stock Alert',
            content: `Part "${part.name}" is low on stock (Qty: ${part.quantity} <= Min: ${part.minQuantity}).`,
            userId: manager.id,
            organizationId: part.organizationId,
            metaData: { partId: part.id },
          },
        });

        // 2. Emit real-time WebSocket event specifically to this manager
        this.gateway.notifyNotification(manager.id, notification);

        // Native PWA Push Notification - Fire and forget
        this.pushService
          .sendNotification(
            manager.id,
            '⚠️ Low Stock Alert',
            `Part "${part.name}" is low on stock (Qty: ${part.quantity}).`,
            `/inventory`,
          )
          .catch((err) => this.logger.error(`Push error: ${err.message}`));

        // 3. Send Email Notification - Fire and forget
        if (manager.user?.email) {
          this.mailService
            .sendInventoryAlert(
              manager.user.email,
              'Low Stock Alert',
              `Part "${part.name}" is running low on stock. Current Quantity: ${part.quantity}. Minimum Required: ${part.minQuantity}. Please review inventory and consider generating a Purchase Order.`,
              `/inventory`,
            )
            .catch((err) =>
              this.logger.error(
                `Failed to send low stock email: ${err.message}`,
              ),
            );
        }
      }
      this.logger.log(
        `Low stock alerts dispatched to ${managers.length} managers.`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to dispatch low stock alerts: ${error.message}`,
      );
    }
  }

  async notifyWorkOrderCompleted(workOrder: any) {
    if (!workOrder.organizationId) return;

    try {
      // Find managers and admins in the same organization
      const managers = await this.prisma.userOrganization.findMany({
        where: {
          organizationId: workOrder.organizationId,
          role: {
            name: {
              in: [
                'ADMINISTRATOR',
                'OWNER',
                'MANAGER',
                'ADMIN',
                'LIMITED ADMINISTRATOR',
                'MAINTENANCE MANAGER',
                'Administrator',
                'Owner',
                'Manager',
                'Admin',
                'Limited Administrator',
                'Maintenance Manager',
                'administrator',
                'owner',
                'manager',
                'admin',
                'limited administrator',
                'maintenance manager',
              ],
            },
          },
        },
        include: { user: true },
      });

      for (const manager of managers) {
        // 1. Create persistent database notification
        const notification = await this.prisma.notification.create({
          data: {
            type: 'WORK_ORDER_COMPLETED',
            title: 'Job card completed',
            content: `Work Order #${workOrder.workOrderNo || workOrder.id.substring(0, 8)}: "${workOrder.title}" has been completed.`,
            userId: manager.id,
            organizationId: workOrder.organizationId,
            metaData: { workOrderId: workOrder.id },
          },
        });

        // 2. Emit real-time WebSocket event specifically to this manager
        this.gateway.notifyNotification(manager.id, notification);

        // Native PWA Push Notification - Fire and forget
        this.pushService
          .sendNotification(
            manager.id,
            '✅ Job card completed',
            `Work Order: ${workOrder.title} has been completed.`,
            `/work-orders/${workOrder.id}`,
          )
          .catch((err) => this.logger.error(`Push error: ${err.message}`));

        // 3. Send Email Notification - Fire and forget
        if (manager.user?.email) {
          this.mailService
            .sendWorkOrderNotification(
              manager.user.email,
              'Job card completed',
              `Work Order #${workOrder.workOrderNo || workOrder.id.substring(0, 8)}: "${workOrder.title}" has been successfully completed.`,
              `/work-orders/${workOrder.id}`,
            )
            .catch((err) =>
              this.logger.error(
                `Failed to send completion email: ${err.message}`,
              ),
            );
        }
      }
      this.logger.log(
        `Work Order completion alerts dispatched to ${managers.length} managers.`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to dispatch Work Order completion alerts: ${error.message}`,
      );
    }
  }

  async notifyWorkOrderReviewed(
    workOrder: any,
    status: 'CLOSED' | 'IN_PROGRESS',
  ) {
    try {
      if (!workOrder.assignedToId) return;

      const userOrg = await this.prisma.userOrganization.findUnique({
        where: { id: workOrder.assignedToId },
        include: { user: true },
      });
      if (!userOrg) return;

      const isApproved = status === 'CLOSED';
      const type = isApproved ? 'WORK_ORDER_APPROVED' : 'WORK_ORDER_REJECTED';
      const title = isApproved
        ? 'Job card approved & closed'
        : 'Job card returned for rework';
      const content = isApproved
        ? `Work Order #${workOrder.workOrderNo || workOrder.id.substring(0, 8)}: "${workOrder.title}" has been reviewed and closed by management.`
        : `Work Order #${workOrder.workOrderNo || workOrder.id.substring(0, 8)}: "${workOrder.title}" was returned to In Progress. Please check closeout comments.`;

      const notification = await this.prisma.notification.create({
        data: {
          type,
          title,
          content,
          userId: userOrg.id,
          organizationId: workOrder.organizationId,
          metaData: { workOrderId: workOrder.id },
        },
      });

      this.gateway.notifyNotification(userOrg.id, notification);

      this.pushService
        .sendNotification(
          userOrg.id,
          isApproved ? 'Job card approved' : '⚠️ Job card returned',
          content,
          `/work-orders/${workOrder.id}`,
        )
        .catch((err) => this.logger.error(`Push error: ${err.message}`));

      if (userOrg.user?.email) {
        this.mailService
          .sendWorkOrderNotification(
            userOrg.user.email,
            title,
            content,
            `/work-orders/${workOrder.id}`,
          )
          .catch((err) =>
            this.logger.error(`Failed to send review email: ${err.message}`),
          );
      }
      this.logger.log(
        `Work Order review alert dispatched to technician (${userOrg.id}).`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to dispatch Work Order review alert: ${error.message}`,
      );
    }
  }

  async notifyAdminOfNewRequest(
    adminId: string,
    organizationId: string,
    req: any,
    adminEmail?: string | null,
    adminPhone?: string | null,
  ) {
    try {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: {
          isEmailEnabled: true,
          emailLimit: true,
          emailUsedThisMonth: true,
          isWhatsAppEnabled: true,
          whatsappLimit: true,
          whatsappUsedThisMonth: true,
        },
      });

      if (!org) return;

      const reqRef = req.requestNumber ? `[${req.requestNumber}] ` : '';
      const title = `NEW REQUEST: ${reqRef}${req.title}`;
      const content = `A new maintenance request requires manager review before spawning a work order.`;

      // 1. In-App Notification (Database + WebSocket) Always free and enabled
      await this.create({
        type: 'APPROVAL_REQUEST',
        title,
        content,
        userId: adminId,
        organizationId,
        metaData: { requestId: req.id, actionUrl: `/requests?id=${req.id}` },
      });

      // 2. Email Notification (Check Toggle and Quota)
      if (adminEmail && org.isEmailEnabled) {
        if (org.emailUsedThisMonth < org.emailLimit) {
          await this.prisma.organization.update({
            where: { id: organizationId },
            data: { emailUsedThisMonth: { increment: 1 } },
          });
          await this.mailService.sendWorkOrderNotification(
            adminEmail,
            title,
            content,
            `/requests?id=${req.id}`,
          );
        } else {
          this.logger.warn(
            `Quota Exceeded for Org ${organizationId}! Allowed: ${org.emailLimit}. Skipping Email to ${adminEmail}.`,
          );
        }
      } else if (adminEmail) {
        this.logger.debug(
          `Skipped Email to ${adminEmail}: Organization has emails disabled.`,
        );
      }

      // 3. WhatsApp Notification (Check Toggle and Quota)
      if (adminPhone && org.isWhatsAppEnabled) {
        if (org.whatsappUsedThisMonth < org.whatsappLimit) {
          // Increment quota
          await this.prisma.organization.update({
            where: { id: organizationId },
            data: { whatsappUsedThisMonth: { increment: 1 } },
          });
          this.logger.log(
            `[WHATSAPP MOCK] Sending WhatsApp to ${adminPhone}: ${title} - ${content} (Quota Used: ${org.whatsappUsedThisMonth + 1}/${org.whatsappLimit})`,
          );
        } else {
          this.logger.warn(
            `[WHATSAPP MOCK] Quota Exceeded for Org ${organizationId}! Allowed: ${org.whatsappLimit}. Skipping WhatsApp to ${adminPhone}.`,
          );
        }
      } else if (adminPhone) {
        this.logger.debug(
          `Skipped WhatsApp to ${adminPhone}: Organization has WhatsApp disabled.`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to notify admin ${adminId} of new request`,
        error,
      );
    }
  }

  async notifyRequesterStatusChange(
    requesterId: string,
    organizationId: string,
    requestOrWorkOrderTitle: string,
    status: string,
    resolutionNotes?: string,
    referenceId?: string,
  ) {
    if (!requesterId) return;

    try {
      const userOrg = await this.prisma.userOrganization.findUnique({
        where: { id: requesterId },
        include: { user: true, organization: true },
      });
      if (!userOrg) return;

      const titleMap: Record<string, string> = {
        TO_ACKNOWLEDGE: 'Request Raised (To Acknowledge)',
        TO_ALLOCATE: 'Request Acknowledged (To Allocate)',
        ALLOCATED: 'Technician Allocated to Your Request',
        UNDER_OBSERVATION: 'Asset Under Observation',
        PARTIALLY_CLOSED: 'Request Partially Closed',
        CLOSED: 'Request Closed',
        CANCELLED: 'Request Cancelled',
        APPROVED: 'Request Allocated',
        IN_PROGRESS: 'Work Started on Your Request',
        COMPLETED: 'Request Completed',
        REJECTED: 'Request Cancelled',
      };

      const title = titleMap[status] || `Request Update: ${status}`;
      let content = `Your request for "${requestOrWorkOrderTitle}" is now ${status.replace('_', ' ')}.`;

      if (status === 'COMPLETED' && resolutionNotes) {
        content += `\n\nResolution Notes: ${resolutionNotes}`;
      }

      const notification = await this.prisma.notification.create({
        data: {
          type: 'REQUEST_STATUS_UPDATE',
          title,
          content,
          userId: requesterId,
          organizationId,
          metaData: { referenceId, status },
        },
      });

      this.gateway.notifyNotification(requesterId, notification);

      this.pushService
        .sendNotification(requesterId, `🔔 ${title}`, content, `/requests`)
        .catch((err) => this.logger.error(`Push error: ${err.message}`));

      if (userOrg.user?.email && userOrg.organization?.isEmailEnabled) {
        if (
          userOrg.organization.emailUsedThisMonth <
          userOrg.organization.emailLimit
        ) {
          await this.prisma.organization.update({
            where: { id: organizationId },
            data: { emailUsedThisMonth: { increment: 1 } },
          });
          this.mailService
            .sendWorkOrderNotification(
              userOrg.user.email,
              title,
              content,
              `/requests`,
            )
            .catch((err) =>
              this.logger.error(
                `Failed to send requester update email: ${err.message}`,
              ),
            );
        } else {
          this.logger.warn(
            `Quota Exceeded for Org ${organizationId}! Allowed: ${userOrg.organization.emailLimit}. Skipping Email to ${userOrg.user.email}.`,
          );
        }
      }
      this.logger.log(
        `Requester update alert dispatched to user: ${requesterId}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to dispatch requester update alert: ${error.message}`,
      );
    }
  }

  async create(data: {
    type: string;
    title: string;
    content: string;
    userId: string;
    organizationId: string;
    metaData?: any;
  }) {
    const notification = await this.prisma.notification.create({
      data,
    });

    // Emit real-time push via socket if user is online
    if (data.userId) {
      this.gateway.notifyNotification(data.userId, notification);
    }
  }
  async findAllForUser(userId: string, organizationId: string, since?: Date) {
    return this.prisma.notification.findMany({
      where: {
        userId,
        organizationId,
        ...(since ? { createdAt: { gt: since } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(id: string, userId: string) {
    return this.prisma.notification.update({
      where: { id, userId },
      data: { isRead: true },
    });
  }

  async markAllAsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  async deleteAllForUser(userId: string) {
    return this.prisma.notification.deleteMany({
      where: { userId },
    });
  }
}
