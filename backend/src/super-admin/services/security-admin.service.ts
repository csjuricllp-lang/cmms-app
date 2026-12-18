import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SecurityAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getMetrics() {
    // 1. Platform admins who are signed in right now (hold an unexpired session)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const activeAdminSessions = await this.prisma.user.count({
      where: {
        systemRole: { not: 'NONE' },
        refreshTokens: { some: { expiresAt: { gt: new Date() } } },
      },
    });

    // 2. Wrong-password attempts in the last 24h (written by the login service)
    const failedLogins = await this.prisma.systemAuditLog.count({
      where: {
        actionType: { in: ['LOGIN_FAILED', 'ACCOUNT_LOCKED'] },
        createdAt: { gte: twentyFourHoursAgo },
      },
    });

    // 3. Accounts Locked
    const accountsLocked = await this.prisma.user.count({
      where: {
        lockedUntil: { gt: new Date() },
      },
    });

    // 4. Active Threats (IP Blacklist count)
    const activeThreats = await this.prisma.globalIpBlacklist.count();

    return {
      activeThreats,
      activeAdminSessions,
      failedLogins24h: failedLogins,
      accountsLocked,
    };
  }

  async getLockedAccounts() {
    return this.prisma.user.findMany({
      where: {
        lockedUntil: { gt: new Date() },
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        lockedUntil: true,
        failedLoginAttempts: true,
      },
    });
  }

  async unlockAccount(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        lockedUntil: null,
        failedLoginAttempts: 0,
      },
    });
  }

  async revokeSession(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Incrementing tokenVersion invalidates all existing JWTs immediately
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        tokenVersion: { increment: 1 },
      },
    });
  }

  async getImpersonations() {
    return this.prisma.systemAuditLog.findMany({
      where: {
        actionType: { in: ['IMPERSONATION_STARTED', 'ORG_IMPERSONATION_STARTED'] },
      },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
