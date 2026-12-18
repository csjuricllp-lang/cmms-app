import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UsageAdminService {
  constructor(private prisma: PrismaService) {}

  async getUsage(organizationId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const [userCount, assetCount, workOrderCount, storage, subscription] =
      await Promise.all([
        this.prisma.userOrganization.count({
          where: {
            organizationId,
            deletedAt: null,
            user: { isTester: false, deletedAt: null },
          },
        }),
        this.prisma.asset.count({ where: { organizationId, deletedAt: null } }),
        this.prisma.workOrder.count({
          where: { organizationId, deletedAt: null },
        }),
        this.prisma.document.aggregate({
          where: { organizationId },
          _sum: { size: true },
        }),
        this.prisma.organizationSubscription.findUnique({
          where: { organizationId },
        }),
      ]);

    return {
      currentUsage: {
        users: userCount,
        assets: assetCount,
        workOrders: workOrderCount,
        storageMB:
          Math.round((Number(storage._sum.size || 0) / (1024 * 1024)) * 100) / 100,
      },
      allowances: {
        maxUsers: subscription?.maxUsers ?? null,
        maxAssets: subscription?.maxAssets ?? null,
        maxWorkOrders: subscription?.maxWorkOrders ?? null,
        maxStorageMB: subscription?.maxStorageMB ?? null,
      },
      exceptionReason: subscription?.allowanceExceptionReason ?? null,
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
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { plan: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    return this.prisma.organizationSubscription.upsert({
      where: { organizationId },
      update: {
        ...limits,
        allowanceExceptionReason: reason,
      },
      create: {
        organizationId,
        planId: org.plan || 'CUSTOM',
        ...limits,
        allowanceExceptionReason: reason,
      },
    });
  }
}
