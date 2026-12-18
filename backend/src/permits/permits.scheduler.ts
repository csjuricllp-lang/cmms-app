import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CronHealthService } from '../super-admin/services/cron-health.service';

import { TenancyContext } from '../common/tenancy.context';

const JOB_KEY = 'permit-expiry';

@Injectable()
export class PermitsScheduler {
  private readonly logger = new Logger(PermitsScheduler.name);

  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogsService,
    private cronHealth: CronHealthService,
  ) {
    this.cronHealth.register(JOB_KEY, 'Permit Auto-Expiry', 'Every hour',
      () => this.handleExpiredPermits(),
    );
  }

  @Cron(CronExpression.EVERY_HOUR)
  async handleExpiredPermits() {
    this.cronHealth.markRunning(JOB_KEY);
    this.logger.log('Running expired permits job...');
    const now = new Date();

    try {
      const expiredPermits = await this.prisma.permit.findMany({
        where: {
          status: 'APPROVED',
          expiresAt: { lt: now },
          deletedAt: null,
        },
      });

      if (expiredPermits.length === 0) {
        this.cronHealth.markSuccess(JOB_KEY);
        return;
      }

      for (const permit of expiredPermits) {
        await this.prisma.permit.update({
          where: { id: permit.id },
          data: { status: 'EXPIRED' },
        });

        if (permit.organizationId) {
          await TenancyContext.runAsync(
            {
              organizationId: permit.organizationId,
              userId: 'SYSTEM',
              userOrgId: 'SYSTEM',
              role: 'ADMIN',
              teamIds: [],
              locationIds: [],
              permissions: ['ALL'],
            },
            async () => {
              await this.auditLogService.create(
                'PERMIT',
                permit.id,
                'STATUS_CHANGE',
                { status: 'EXPIRED' },
                { status: 'APPROVED' },
              );
            },
          );
        } else {
          await this.auditLogService.create(
            'PERMIT',
            permit.id,
            'STATUS_CHANGE',
            { status: 'EXPIRED' },
            { status: 'APPROVED' },
          );
        }

        this.logger.log(`Permit ${permit.number} expired.`);
      }

      this.logger.log(`Expired ${expiredPermits.length} permits.`);
      this.cronHealth.markSuccess(JOB_KEY);
    } catch (err: any) {
      this.cronHealth.markFailed(JOB_KEY, err?.message || 'Unknown error');
      this.logger.error('Permit expiry job failed', err);
    }
  }
}
