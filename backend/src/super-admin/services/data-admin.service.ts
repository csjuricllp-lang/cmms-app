import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DataAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getTenantMetrics() {
    // Get all organizations
    const orgs = await this.prisma.organization.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            members: true,
            assets: { where: { deletedAt: null } },
            workOrders: { where: { deletedAt: null } },
          },
        },
      },
    });

    // Map to a friendlier format
    return orgs.map((org) => ({
      id: org.id,
      name: org.name,
      userCount: org._count.members,
      assetCount: org._count.assets,
      workOrderCount: org._count.workOrders,
      // Rough estimation of DB size: very naive heuristic for demonstration
      // Assume 1MB base + 5KB per user + 10KB per asset + 15KB per WO
      estimatedSizeMb: (
        1 +
        org._count.members * 0.005 +
        org._count.assets * 0.01 +
        org._count.workOrders * 0.015
      ).toFixed(2),
    }));
  }

  async runGarbageCollection(
    adminUserId: string,
    dryRun?: boolean,
    targetOrgId?: string,
  ) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const assetWhere: any = {
      deletedAt: {
        not: null,
        lte: thirtyDaysAgo,
      },
    };
    const woWhere: any = { ...assetWhere };

    if (targetOrgId) {
      assetWhere.organizationId = targetOrgId;
      woWhere.organizationId = targetOrgId;
    }

    if (dryRun) {
      const deletedUsersCount = targetOrgId
        ? 0
        : await this.prisma.user.count({
            where: { deletedAt: { not: null, lte: thirtyDaysAgo } },
          });
      const deletedAssetsCount = await this.prisma.asset.count({
        where: assetWhere,
      });
      const deletedWosCount = await this.prisma.workOrder.count({
        where: woWhere,
      });

      const totalPurged =
        deletedUsersCount + deletedAssetsCount + deletedWosCount;
      return { success: true, purgedCount: totalPurged, dryRun: true };
    }

    // Delete users soft-deleted > 30 days ago (only if no targetOrgId, since users span orgs)
    let deletedUsers = { count: 0 };
    if (!targetOrgId) {
      deletedUsers = await this.prisma.user.deleteMany({
        where: {
          deletedAt: {
            not: null,
            lte: thirtyDaysAgo,
          },
        },
      });
    }

    // Delete assets
    const deletedAssets = await this.prisma.asset.deleteMany({
      where: assetWhere,
    });

    // Delete work orders
    const deletedWos = await this.prisma.workOrder.deleteMany({
      where: woWhere,
    });

    const totalPurged =
      deletedUsers.count + deletedAssets.count + deletedWos.count;

    // Log the action
    await this.prisma.systemAuditLog.create({
      data: {
        organizationId: 'SYSTEM',
        actionType: 'GARBAGE_COLLECTION_RUN',
        actorId: adminUserId,
        targetEntity: targetOrgId || 'SYSTEM',
        ipAddress: '127.0.0.1',
        snapshot: {
          purgedCount: totalPurged,
          cutoffDate: thirtyDaysAgo,
          targetOrgId,
        },
      },
    });

    return { success: true, purgedCount: totalPurged, dryRun: false };
  }
}
