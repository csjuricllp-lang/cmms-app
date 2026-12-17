import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class OrganizationsAdminService {
  constructor(private prisma: PrismaService) {}

  async findAll(page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.organization.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: {
              members: true,
              assets: { where: { deletedAt: null } },
              workOrders: { where: { deletedAt: null } },
              locations: { where: { deletedAt: null } },
              parts: { where: { deletedAt: null } },
              vendors: { where: { deletedAt: null } },
              customers: { where: { deletedAt: null } },
              pmSchedules: { where: { deletedAt: null } },
              meters: { where: { deletedAt: null } },
            },
          },
          members: {
            where: {
              role: {
                name: { in: ['ADMIN', 'OWNER', 'ADMINISTRATOR'] },
              },
            },
            include: { user: true },
            take: 1,
          },
        },
      }),
      this.prisma.organization.count(),
    ]);

    return {
      items,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async createOrganization(name: string) {
    return this.prisma.organization.create({
      data: {
        name,
        plan: 'ENTERPRISE', // Bypass subscription limits for testing
        status: 'ACTIVE',
        subscriptionEndsAt: new Date(
          new Date().setFullYear(new Date().getFullYear() + 1),
        ), // 1 year from now
      },
    });
  }

  async findOne(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            members: true,
            assets: { where: { deletedAt: null } },
            workOrders: { where: { deletedAt: null } },
            locations: { where: { deletedAt: null } },
            parts: { where: { deletedAt: null } },
            vendors: { where: { deletedAt: null } },
            customers: { where: { deletedAt: null } },
            pmSchedules: { where: { deletedAt: null } },
            meters: { where: { deletedAt: null } },
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                lastActiveAt: true,
              },
            },
            role: true,
          },
        },
      },
    });

    if (!org) return null;

    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId: id },
    });

    const documents = await this.prisma.document.findMany({
      where: { organizationId: id },
      select: { size: true },
    });
    const totalStorageBytes = documents.reduce(
      (sum, doc) => sum + (doc.size || 0),
      0,
    );

    let lastLoginDate = null;
    let lastLoginUser = null;
    org.members.forEach((member: any) => {
      if (member.user.lastActiveAt) {
        if (
          !lastLoginDate ||
          new Date(member.user.lastActiveAt) > new Date(lastLoginDate)
        ) {
          lastLoginDate = member.user.lastActiveAt;
          lastLoginUser = member.user;
        }
      }
    });

    return {
      ...org,
      totalStorageBytes,
      subscription,
      lastLogin: lastLoginDate
        ? {
            date: lastLoginDate,
            user: lastLoginUser,
          }
        : null,
    };
  }

  async updateStatus(
    id: string,
    status:
      | 'ACTIVE'
      | 'SUSPENDED'
      | 'PENDING_DELETION'
      | 'PENDING_APPROVAL'
      | 'ARCHIVED',
    reason?: string,
  ) {
    // Audit log will be captured by the interceptor
    return this.prisma.organization.update({
      where: { id },
      data: { status },
    });
  }

  async updateTier(id: string, planId: string) {
    // Requires OrganizationSubscription to exist or create it
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });
    if (!plan) throw new Error('Plan not found');

    const org = await this.prisma.organization.update({
      where: { id },
      data: { plan: plan.name },
    });

    await this.prisma.organizationSubscription.upsert({
      where: { organizationId: id },
      update: { planId, forceSetByAdmin: true },
      create: { organizationId: id, planId, forceSetByAdmin: true },
    });

    return org;
  }

  async exportOrganizationData(id: string) {
    const data = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            role: true,
          },
        },
        assets: true,
        locations: true,
        parts: true,
        workOrders: true,
        meters: true,
        vendors: true,
        customers: true,
        invoices: true,
      },
    });

    if (!data) throw new Error('Organization not found');
    return data;
  }

  async updateOrganization(id: string, data: any) {
    const allowedFields = [
      'isEmailEnabled',
      'emailLimit',
      'isWhatsAppEnabled',
      'whatsappLimit',
      'modules',
    ];
    const updateData: any = {};
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    if (Object.keys(updateData).length === 0) {
      return this.prisma.organization.findUnique({ where: { id } });
    }

    return this.prisma.organization.update({
      where: { id },
      data: updateData,
    });
  }

  async updateModules(id: string, modules: string[]) {
    return this.prisma.organization.update({
      where: { id },
      data: { modules },
      select: { id: true, name: true, modules: true },
    });
  }

  async hardDeleteOrganization(id: string, confirmationName: string) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new Error('Organization not found');

    if (org.name !== confirmationName) {
      throw new Error(
        `Confirmation name "${confirmationName}" does not match organization name "${org.name}"`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // Assuming Prisma's onDelete: Cascade handles the related rows
      await tx.organization.delete({
        where: { id },
      });
    });

    return { success: true, message: `Organization ${id} permanently deleted` };
  }
}
