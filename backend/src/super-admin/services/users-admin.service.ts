import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UsersAdminService {
  constructor(private prisma: PrismaService) {}

  async findAll(
    page: number = 1,
    limit: number = 20,
    search?: string,
    organizationId?: string,
    accountType?: string,
    hideTestUsers?: boolean,
    status?: string,
  ) {
    const skip = (page - 1) * limit;

    const andConditions: any[] = [];

    // 1. Search condition (name or email)
    if (search && search.trim()) {
      andConditions.push({
        OR: [
          { name: { contains: search.trim(), mode: 'insensitive' as const } },
          { email: { contains: search.trim(), mode: 'insensitive' as const } },
        ],
      });
    }

    // 2. Organization filter
    if (organizationId && organizationId !== 'ALL') {
      if (organizationId === 'orphan' || organizationId === 'none') {
        andConditions.push({
          organizations: { none: {} },
        });
      } else {
        andConditions.push({
          organizations: {
            some: {
              organizationId: organizationId,
            },
          },
        });
      }
    }

    // 3. Status filter ('ACTIVE' | 'DISABLED')
    if (status && status !== 'ALL') {
      if (status.toUpperCase() === 'ACTIVE') {
        andConditions.push({ isActive: true });
      } else if (status.toUpperCase() === 'DISABLED') {
        andConditions.push({ isActive: false });
      }
    }

    // 4. Account Type filter ('ALL' | 'CLIENT' | 'SUPER_ADMIN' | 'ORPHAN' | 'TEST')
    if (accountType && accountType.toUpperCase() !== 'ALL') {
      const type = accountType.toUpperCase();
      if (type === 'ORPHAN') {
        andConditions.push({ organizations: { none: {} } });
      } else if (type === 'TEST') {
        andConditions.push({
          OR: [
            { email: { endsWith: '@test.local', mode: 'insensitive' as const } },
            { name: { contains: '[TEST]', mode: 'insensitive' as const } },
            { isTester: true },
          ],
        });
      } else if (type === 'SUPER_ADMIN') {
        andConditions.push({
          systemRole: { in: ['SYSTEM_ADMIN', 'SUPER_ADMIN'] },
        });
      } else if (type === 'CLIENT') {
        andConditions.push({
          organizations: { some: {} },
          NOT: [
            { email: { endsWith: '@test.local', mode: 'insensitive' as const } },
            { name: { contains: '[TEST]', mode: 'insensitive' as const } },
          ],
        });
      }
    }

    // 5. Hide Test Users (if hideTestUsers is true and accountType is not explicitly 'TEST')
    if (hideTestUsers && accountType?.toUpperCase() !== 'TEST') {
      andConditions.push({
        NOT: [
          { email: { endsWith: '@test.local', mode: 'insensitive' as const } },
          { name: { contains: '[TEST]', mode: 'insensitive' as const } },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [items, total, orphanCount, testCount, totalAll] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          name: true,
          phone: true,
          jobTitle: true,
          department: true,
          systemRole: true,
          isActive: true,
          isTester: true,
          twoFactorEnabled: true,
          lastLoginAt: true,
          lastLoginIp: true,
          lastActiveAt: true,
          failedLoginAttempts: true,
          lockedUntil: true,
          createdAt: true,
          updatedAt: true,
          deactivatedAt: true,
          deactivationReason: true,
          deactivatedById: true,
          organizations: {
            where: { deletedAt: null },
            include: {
              organization: { select: { id: true, name: true, status: true } },
              role: { select: { id: true, name: true } },
            },
          },
          refreshTokens: {
            select: {
              id: true,
              device: true,
              ipAddress: true,
              lastActiveAt: true,
            },
            orderBy: { lastActiveAt: 'desc' },
          },
        },
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count({ where: { organizations: { none: {} } } }),
      this.prisma.user.count({
        where: {
          OR: [
            { email: { endsWith: '@test.local', mode: 'insensitive' as const } },
            { name: { contains: '[TEST]', mode: 'insensitive' as const } },
            { isTester: true },
          ],
        },
      }),
      this.prisma.user.count(),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      counts: {
        total: totalAll,
        filtered: total,
        orphanCount,
        testCount,
      },
    };
  }

  async assignToOrganization(userId: string, organizationId: string, roleName?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const org = await this.prisma.organization.findUnique({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Organization not found');

    // Use the role asked for; otherwise the least-privileged everyday role.
    // Never fall back to "whatever role was created first", which is usually Admin.
    let role: any = null;
    if (roleName) {
      role = await this.prisma.role.findFirst({
        where: { organizationId, name: { equals: roleName, mode: 'insensitive' } },
      });
      if (!role) {
        throw new BadRequestException(
          `"${org.name}" has no role called "${roleName}".`,
        );
      }
    } else {
      for (const name of ['TECHNICIAN', 'Technician', 'REQUESTER', 'Requester']) {
        role = await this.prisma.role.findFirst({ where: { organizationId, name } });
        if (role) break;
      }
      if (!role) {
        role = await this.prisma.role.create({
          data: { name: 'TECHNICIAN', organizationId },
        });
      }
    }

    return this.prisma.userOrganization.upsert({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      create: {
        userId,
        organizationId,
        roleId: role.id,
      },
      update: {
        roleId: role.id,
        deletedAt: null,
      },
      include: {
        organization: { select: { id: true, name: true } },
        role: { select: { id: true, name: true } },
      },
    });
  }

  async toggleTesterStatus(userId: string, isTester: boolean) {
    await this.requireUser(userId);
    return this.prisma.user.update({
      where: { id: userId },
      data: { isTester },
      select: { id: true, isTester: true },
    });
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, systemRole: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** Admins cannot lock themselves out, and support staff cannot act on platform admins. */
  private async assertCanManage(targetId: string, actor: { id: string; systemRole?: string }) {
    const target = await this.requireUser(targetId);
    if (target.id === actor.id) {
      throw new ForbiddenException('You cannot do this to your own account.');
    }
    if (target.systemRole !== 'NONE' && actor.systemRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only a super admin can manage another platform admin.');
    }
    return target;
  }

  async suspendUser(
    userId: string,
    reason: string,
    actor: { id: string; systemRole?: string },
  ) {
    await this.assertCanManage(userId, actor);

    // End every session: refresh tokens go, and bumping tokenVersion voids
    // access tokens that are already out there.
    await this.prisma.refreshToken.deleteMany({ where: { userId } });

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        isActive: false,
        deactivatedAt: new Date(),
        deactivationReason: reason,
        deactivatedById: actor.id,
        tokenVersion: { increment: 1 },
      },
      select: { id: true, isActive: true, deactivatedAt: true, deactivationReason: true },
    });
  }

  async activateUser(userId: string) {
    await this.requireUser(userId);
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        isActive: true,
        deactivatedAt: null,
        deactivationReason: null,
        deactivatedById: null,
        lockedUntil: null,
        failedLoginAttempts: 0,
      },
      select: { id: true, isActive: true },
    });
  }

  async signOutAllSessions(userId: string, actor: { id: string; systemRole?: string }) {
    await this.assertCanManage(userId, actor);
    const [{ count }] = await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { userId } }),
      this.prisma.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
        select: { id: true },
      }),
    ]);
    return { success: true, sessionsEnded: count };
  }

  async signOutSession(userId: string, sessionId: string) {
    const session = await this.prisma.refreshToken.findFirst({
      where: { id: sessionId, userId },
      select: { id: true },
    });
    if (!session) throw new NotFoundException('Session not found');
    await this.prisma.refreshToken.delete({ where: { id: sessionId } });
    return { success: true };
  }
}
