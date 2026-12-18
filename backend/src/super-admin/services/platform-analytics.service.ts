import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import axios from 'axios';
import Redis from 'ioredis';

@Injectable()
export class PlatformAnalyticsService {
  constructor(private prisma: PrismaService) {}

  async getMetricsSnapshot() {
    const totalOrgs = await this.prisma.organization.count({
      where: { deletedAt: null },
    });

    const activeOrgs = await this.prisma.organization.count({
      where: { status: 'ACTIVE', deletedAt: null },
    });

    const totalUsers = await this.prisma.user.count({
      where: { deletedAt: null },
    });

    const recentActivity = await this.prisma.systemAuditLog.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, email: true } } },
    });

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const paymentsAggregation = await this.prisma.payment.aggregate({
      _sum: {
        amount: true,
      },
      where: {
        status: 'SUCCESS',
        date: {
          gte: thirtyDaysAgo,
        },
      },
    });

    const mrrDecimal = paymentsAggregation._sum.amount || 0;
    const monthlyRecurringRevenueCents = Math.round(Number(mrrDecimal) * 100);

    const orgsNeedingAttention = await this.prisma.organization.findMany({
      where: {
        status: { in: ['SUSPENDED', 'PENDING_DELETION', 'PENDING_APPROVAL'] },
        deletedAt: null,
      },
      take: 5,
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, status: true, updatedAt: true },
    });

    // Subscriptions by Plan (Pie Chart Data)
    const plansDistribution = await this.prisma.organization.groupBy({
      by: ['plan'],
      where: { deletedAt: null },
      _count: { _all: true },
    });

    // Organizations without a plan used to be counted as 0 and dropped.
    const formattedPlans = plansDistribution.map((p) => ({
      name: p.plan || 'No plan',
      value: p._count._all,
    }));

    // Historical Growth (Line Chart Data for last 6 months)
    const historicalGrowth: { month: string; tenants: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1); // first, so e.g. 31 March minus one month is not 3 March
      d.setMonth(d.getMonth() - i);
      d.setHours(0, 0, 0, 0);

      const endD = new Date(d);
      endD.setMonth(endD.getMonth() + 1);

      const count = await this.prisma.organization.count({
        where: { createdAt: { gte: d, lt: endD } },
      });

      historicalGrowth.push({
        month: d.toLocaleString('default', { month: 'short', year: '2-digit' }),
        tenants: count,
      });
    }

    return {
      // Every query above succeeded, so the API and database are reachable.
      systemHealth: 'ONLINE',
      totalOrganizations: totalOrgs,
      activeOrganizations: activeOrgs,
      totalUsers,
      monthlyRecurringRevenueCents,
      recentActivity,
      orgsNeedingAttention,
      plansDistribution: formattedPlans,
      historicalGrowth,
    };
  }

  async getAuditLogs(params: {
    page: number;
    limit: number;
    search?: string;
    actor?: string;
    organization?: string;
    action?: string;
    date?: string;
  }) {
    const { page, limit, search, actor, organization, action, date } = params;
    const skip = (page - 1) * limit;

    const where: any = {};

    const and: any[] = [];
    if (search) {
      and.push({
        OR: [
          { actionType: { contains: search, mode: 'insensitive' } },
          { targetEntity: { contains: search, mode: 'insensitive' } },
          { targetId: { contains: search, mode: 'insensitive' } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
          { user: { name: { contains: search, mode: 'insensitive' } } },
        ],
      });
    }

    // 'system' = automatic entries with no person behind them,
    // 'admin' = actions a signed-in person took, anything else = that user's id.
    if (actor === 'system') {
      and.push({ actorId: null });
    } else if (actor === 'admin') {
      and.push({ actorId: { not: null } });
    } else if (actor) {
      and.push({ actorId: actor });
    }

    // Admin actions are stored under SYSTEM with the company as the target.
    if (organization) {
      and.push({
        OR: [{ targetId: organization }, { organizationId: organization }],
      });
    }

    const actionPatterns: Record<string, any> = {
      CREATE: { actionType: { startsWith: 'POST' } },
      UPDATE: {
        OR: [
          { actionType: { startsWith: 'PATCH' } },
          { actionType: { startsWith: 'PUT' } },
        ],
      },
      DELETE: { actionType: { startsWith: 'DELETE' } },
      LOGIN: {
        OR: [
          { actionType: { contains: 'LOGIN' } },
          { actionType: { contains: 'LOCKED' } },
          { actionType: { contains: 'IMPERSONATION' } },
        ],
      },
    };
    if (action) {
      and.push(
        actionPatterns[action] || {
          actionType: { contains: action, mode: 'insensitive' },
        },
      );
    }
    if (and.length) where.AND = and;

    if (date) {
      const now = new Date();
      if (date === 'today') {
        now.setHours(0, 0, 0, 0);
        where.createdAt = { gte: now };
      } else if (date === '7d') {
        now.setDate(now.getDate() - 7);
        where.createdAt = { gte: now };
      } else if (date === '30d') {
        now.setDate(now.getDate() - 30);
        where.createdAt = { gte: now };
      }
    }

    const [data, total] = await Promise.all([
      this.prisma.systemAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      }),
      this.prisma.systemAuditLog.count({ where }),
    ]);

    return { data, total };
  }

  async getIntegrationsHealth() {
    const integrations: any[] = [];

    // 1. Database (PostgreSQL)
    const dbStart = performance.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      integrations.push({
        id: 'database',
        name: 'PostgreSQL Database',
        status: 'Healthy',
        latency: Math.round(performance.now() - dbStart),
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      integrations.push({
        id: 'database',
        name: 'PostgreSQL Database',
        status: 'Unhealthy',
        latency: Math.round(performance.now() - dbStart),
        updatedAt: new Date().toISOString(),
      });
    }

    // 2. Redis Cache / Queues
    const redisStart = performance.now();
    try {
      const redisClient = new Redis(
        process.env.REDIS_URL || 'redis://localhost:6379',
        {
          maxRetriesPerRequest: 0,
          connectTimeout: 2000, // 2 seconds
          retryStrategy: () => null, // Do not retry on failure
        },
      );
      await redisClient.ping();
      redisClient.disconnect();
      integrations.push({
        id: 'redis',
        name: 'Redis Cache & Queues',
        status: 'Healthy',
        latency: Math.round(performance.now() - redisStart),
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      integrations.push({
        id: 'redis',
        name: 'Redis Cache & Queues',
        status: 'Unhealthy',
        latency: Math.round(performance.now() - redisStart),
        updatedAt: new Date().toISOString(),
      });
    }

    // 3. Razorpay API
    const rzpStart = performance.now();
    try {
      // Just a lightweight unauthenticated check to Razorpay public endpoint, or authenticating
      // to the Razorpay base API URL to see if it responds.
      await axios.get('https://api.razorpay.com/v1/', { timeout: 3000 });
      integrations.push({
        id: 'razorpay',
        name: 'Razorpay Billing',
        status: 'Healthy',
        latency: Math.round(performance.now() - rzpStart),
        updatedAt: new Date().toISOString(),
      });
    } catch (e: any) {
      // 401 Unauthorized is actually a "Healthy" network response because Razorpay API is up!
      if (
        e.response &&
        (e.response.status === 401 || e.response.status === 400)
      ) {
        integrations.push({
          id: 'razorpay',
          name: 'Razorpay Billing',
          status: 'Healthy',
          latency: Math.round(performance.now() - rzpStart),
          updatedAt: new Date().toISOString(),
        });
      } else {
        integrations.push({
          id: 'razorpay',
          name: 'Razorpay Billing',
          status: 'Unhealthy',
          latency: Math.round(performance.now() - rzpStart),
          updatedAt: new Date().toISOString(),
        });
      }
    }

    return integrations;
  }
}
