import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UsageAdminService {
  constructor(private prisma: PrismaService) {}

  async getUsage(organizationId: string) {
    const [userCount, assetCount, workOrderCount, subscription] =
      await Promise.all([
        this.prisma.userOrganization.count({
          where: {
            organizationId,
            user: { isTester: false },
          },
        }),
        this.prisma.asset.count({ where: { organizationId } }),
        this.prisma.workOrder.count({ where: { organizationId } }),
        this.prisma.organizationSubscription.findUnique({
          where: { organizationId },
        }),
      ]);

    return {
      currentUsage: {
        users: userCount,
        assets: assetCount,
        workOrders: workOrderCount,
        storageMB: 0, // Storage calculation placeholder
      },
      allowances: {
        maxUsers: subscription?.maxUsers || null,
        maxAssets: subscription?.maxAssets || null,
        maxWorkOrders: subscription?.maxWorkOrders || null,
        maxStorageMB: subscription?.maxStorageMB || null,
      },
    };
  }

  async grantException(
    organizationId: string,
    limits: {
      maxUsers?: number;
      maxAssets?: number;
      maxWorkOrders?: number;
      maxStorageMB?: number;
    },
    reason: string,
  ) {
    if (!reason) throw new BadRequestException('Exception requires a reason');

    return this.prisma.organizationSubscription.upsert({
      where: { organizationId },
      update: {
        ...limits,
        allowanceExceptionReason: reason,
      },
      create: {
        organizationId,
        planId: 'custom-exception', // Or standard plan id
        ...limits,
        allowanceExceptionReason: reason,
      },
    });
  }
}
