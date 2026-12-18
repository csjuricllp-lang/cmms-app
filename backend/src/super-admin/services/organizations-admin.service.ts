import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const ORG_STATUSES = [
  'ACTIVE',
  'SUSPENDED',
  'PENDING_DELETION',
  'PENDING_APPROVAL',
  'ARCHIVED',
] as const;
type OrgStatus = (typeof ORG_STATUSES)[number];

/** Roles that count as the company's main administrator in the list view. */
const ADMIN_ROLE_NAMES = ['ADMIN', 'OWNER', 'ADMINISTRATOR', 'MANAGEMENT'];

const activeCounts = {
  members: { where: { deletedAt: null } },
  assets: { where: { deletedAt: null } },
  workOrders: { where: { deletedAt: null } },
  locations: { where: { deletedAt: null } },
  parts: { where: { deletedAt: null } },
  vendors: { where: { deletedAt: null } },
  customers: { where: { deletedAt: null } },
  pmSchedules: { where: { deletedAt: null } },
  meters: { where: { deletedAt: null } },
} as const;

@Injectable()
export class OrganizationsAdminService {
  constructor(private prisma: PrismaService) {}

  async findAll(
    page: number = 1,
    limit: number = 20,
    search?: string,
    status?: string,
  ) {
    page = Math.max(1, page || 1);
    limit = Math.min(Math.max(1, limit || 20), 200);
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { id: q },
        {
          members: {
            some: {
              deletedAt: null,
              user: {
                OR: [
                  { email: { contains: q, mode: 'insensitive' } },
                  { name: { contains: q, mode: 'insensitive' } },
                ],
              },
            },
          },
        },
      ];
    }
    if (status && status !== 'ALL') {
      if (!ORG_STATUSES.includes(status as OrgStatus)) {
        throw new BadRequestException(`Unknown status "${status}".`);
      }
      where.status = status;
    }

    const [items, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: activeCounts },
          members: {
            where: {
              deletedAt: null,
              OR: [
                { isAdmin: true },
                { role: { name: { in: ADMIN_ROLE_NAMES, mode: 'insensitive' } } },
              ],
            },
            include: { user: { select: { id: true, name: true, email: true } } },
            orderBy: { user: { createdAt: 'asc' } },
            take: 1,
          },
        },
      }),
      this.prisma.organization.count({ where }),
    ]);

    const ids = items.map((o) => o.id);
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [subscriptions, revenue, storage] = ids.length
      ? await Promise.all([
          this.prisma.organizationSubscription.findMany({
            where: { organizationId: { in: ids } },
          }),
          this.prisma.payment.groupBy({
            by: ['organizationId'],
            where: {
              organizationId: { in: ids },
              status: 'SUCCESS',
              date: { gte: since },
            },
            _sum: { amount: true },
          }),
          this.prisma.document.groupBy({
            by: ['organizationId'],
            where: { organizationId: { in: ids } },
            _sum: { size: true },
          }),
        ])
      : [[], [], []];

    const subByOrg = new Map(subscriptions.map((s) => [s.organizationId, s]));
    const revByOrg = new Map(
      revenue.map((r) => [r.organizationId, Number(r._sum.amount || 0)]),
    );
    const storageByOrg = new Map(
      (storage as any[]).map((d) => [d.organizationId, Number(d._sum.size || 0)]),
    );

    return {
      items: items.map((o) => ({
        ...o,
        usersCount: o._count.members,
        subscription: subByOrg.get(o.id) || null,
        mrr: revByOrg.get(o.id) || 0,
        storageBytes: storageByOrg.get(o.id) || 0,
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /**
   * A sandbox company for trying things out. It starts with no members and is
   * marked so the test-data seeder may write into it.
   */
  async createOrganization(name: string) {
    const trimmed = (name || '').trim();
    if (!trimmed) throw new BadRequestException('Name is required.');
    return this.prisma.organization.create({
      data: {
        name: trimmed,
        plan: 'SANDBOX',
        status: 'ACTIVE',
        featureFlags: { sandbox: true },
        subscriptionEndsAt: new Date(
          new Date().setFullYear(new Date().getFullYear() + 1),
        ),
      },
    });
  }

  async findOne(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        _count: { select: activeCounts },
        members: {
          where: { deletedAt: null },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
                lastActiveAt: true,
                lastLoginAt: true,
              },
            },
            role: true,
          },
          orderBy: { user: { createdAt: 'asc' } },
        },
      },
    });

    if (!org) throw new NotFoundException('Organization not found.');

    const [subscription, storage] = await Promise.all([
      this.prisma.organizationSubscription.findUnique({
        where: { organizationId: id },
      }),
      this.prisma.document.aggregate({
        where: { organizationId: id },
        _sum: { size: true },
      }),
    ]);

    let lastLogin: { date: Date; user: any } | null = null;
    for (const member of org.members as any[]) {
      const seen = member.user.lastActiveAt || member.user.lastLoginAt;
      if (seen && (!lastLogin || new Date(seen) > new Date(lastLogin.date))) {
        lastLogin = { date: seen, user: member.user };
      }
    }

    return {
      ...org,
      totalStorageBytes: Number(storage._sum.size || 0),
      subscription,
      lastLogin,
    };
  }

  private async requireOrg(id: string) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found.');
    return org;
  }

  /**
   * Changing status takes effect on the company's next request (see
   * auth/org-access.ts): suspended, archived and pending-deletion companies are
   * signed out and cannot sign back in until reactivated.
   */
  async updateStatus(id: string, status: OrgStatus, _reason?: string) {
    if (!ORG_STATUSES.includes(status)) {
      throw new BadRequestException(`Unknown status "${status}".`);
    }
    await this.requireOrg(id);
    return this.prisma.organization.update({
      where: { id },
      data: { status },
    });
  }

  /**
   * Plan, seat limit and access end date in one place. The organization row
   * holds what login enforces (plan name, subscriptionEndsAt); the subscription
   * row holds limits and trial/renewal details.
   */
  async updatePlan(
    id: string,
    dto: {
      plan?: string;
      status?: 'TRIAL' | 'ACTIVE' | 'CANCELLED';
      accessEndsAt?: string | null;
      maxUsers?: number | null;
      maxAssets?: number | null;
    },
  ) {
    const org = await this.requireOrg(id);
    const plan = dto.plan?.trim() || org.plan;
    const endsAt =
      dto.accessEndsAt === undefined
        ? undefined
        : dto.accessEndsAt === null || dto.accessEndsAt === ''
          ? null
          : new Date(dto.accessEndsAt);
    if (endsAt && isNaN(endsAt.getTime())) {
      throw new BadRequestException('Access end date is not a valid date.');
    }

    const subData: any = { planId: plan, forceSetByAdmin: true };
    if (dto.status) subData.status = dto.status;
    if (dto.maxUsers !== undefined) subData.maxUsers = dto.maxUsers;
    if (dto.maxAssets !== undefined) subData.maxAssets = dto.maxAssets;
    if (endsAt !== undefined) {
      subData.renewalDate = endsAt;
      if (dto.status === 'TRIAL') subData.trialEndsAt = endsAt;
    }

    const [updatedOrg, subscription] = await this.prisma.$transaction([
      this.prisma.organization.update({
        where: { id },
        data: {
          plan,
          ...(endsAt !== undefined ? { subscriptionEndsAt: endsAt } : {}),
        },
      }),
      this.prisma.organizationSubscription.upsert({
        where: { organizationId: id },
        update: subData,
        create: { organizationId: id, ...subData },
      }),
    ]);
    return { ...updatedOrg, subscription };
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

    if (!data) throw new NotFoundException('Organization not found.');
    return data;
  }

  async updateOrganization(id: string, data: any) {
    await this.requireOrg(id);
    const allowedFields = [
      'isEmailEnabled',
      'emailLimit',
      'isWhatsAppEnabled',
      'whatsappLimit',
      'modules',
    ];
    const updateData: any = {};
    for (const field of allowedFields) {
      if (data?.[field] !== undefined) {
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
    if (!Array.isArray(modules) || modules.some((m) => typeof m !== 'string')) {
      throw new BadRequestException('Modules must be a list of module keys.');
    }
    await this.requireOrg(id);
    return this.prisma.organization.update({
      where: { id },
      data: { modules },
      select: { id: true, name: true, modules: true },
    });
  }

  async hardDeleteOrganization(id: string, confirmationName: string) {
    const org = await this.requireOrg(id);

    if (org.name !== confirmationName) {
      throw new BadRequestException(
        `The name you typed does not match "${org.name}".`,
      );
    }

    await this.prisma.organization.delete({ where: { id } });

    return { success: true, message: `Organization ${org.name} permanently deleted` };
  }
}
