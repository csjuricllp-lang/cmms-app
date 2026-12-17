import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';
import { isAdminMember } from '../auth/constants/app-roles';
import {
  SYNC_ENTITY_TYPE,
  SyncActor,
  visibleWorkOrders,
} from './sync-policy';

@Injectable()
export class SyncService {
  constructor(private prisma: PrismaService) {}

  private currentActor(): SyncActor {
    const isAdmin = isAdminMember(TenancyContext.role);
    return {
      userOrgId: TenancyContext.userOrgId,
      organizationId: TenancyContext.organizationId,
      can: (permission) => isAdmin || TenancyContext.hasPermission(permission),
    };
  }

  /**
   * Delta pull: Fetches changes since lastSyncAt
   */
  async pull(lastSyncAt: Date, deviceId: string) {
    const orgId = TenancyContext.organizationId;

    const actor = this.currentActor();
    const changes: any[] = [];

    if (actor.can('work-orders.read')) {
      const logs = await this.prisma.changeLog.findMany({
        where: {
          organizationId: orgId,
          entityType: SYNC_ENTITY_TYPE,
          changedAt: { gt: lastSyncAt },
        },
        orderBy: { changedAt: 'asc' },
      });
      const workOrders = await this.prisma.workOrder.findMany({
        where: {
          id: { in: logs.map((log) => log.entityId) },
          ...visibleWorkOrders(actor),
        },
      });
      const byId = new Map(workOrders.map((wo) => [wo.id, wo]));
      for (const log of logs) {
        const data = byId.get(log.entityId);
        if (data) changes.push({ ...log, data });
      }
    }

    // Update SyncState for tracking
    await this.prisma.syncState.upsert({
      where: { userId_deviceId: { userId: TenancyContext.userId, deviceId } },
      update: { lastSyncAt: new Date() },
      create: {
        userId: TenancyContext.userId,
        deviceId,
        organizationId: orgId,
        lastSyncAt: new Date(),
      },
    });

    return changes;
  }
}
