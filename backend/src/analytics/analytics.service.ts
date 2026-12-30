import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';
import { Prisma } from '@prisma/client';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { SLAService } from '../sla/sla.service';
import { calculateTrendString } from './trend';

@Injectable()
export class AnalyticsService {
  constructor(
    private prisma: PrismaService,
    private slaService: SLAService,
  ) {}

  /**
   * Only the numbers the Dashboard page shows, computed with the same formulas as
   * getDashboardStats but in two parallel rounds instead of ~70 queries in a row.
   * The Analytics page still uses getDashboardStats for its full report.
   */
  async getDashboardSummary(
    organizationId: string,
    filters?: any,
    userContext?: any,
  ) {
    const timezone = filters?.timezone || 'UTC';
    const assetWhere = this.buildWhere(organizationId, filters, userContext);
    const woWhere = this.buildWOWhere(organizationId, filters, userContext);
    const requestWhere = this.buildRequestWhere(organizationId, filters);

    const dateRangeCondition = this.getDateRangeCondition(
      filters?.dateRange,
      timezone,
    );
    const rangeStart =
      dateRangeCondition?.gte ||
      fromZonedTime(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), timezone);
    const rangeEnd = dateRangeCondition?.lte;

    // Previous period of the same length, for the trend arrows
    const periodDuration = Date.now() - rangeStart.getTime();
    const prevPeriodStart = new Date(rangeStart.getTime() - periodDuration);
    const prevPeriodEnd = rangeStart;
    const prevCreated = { gte: prevPeriodStart, lte: prevPeriodEnd };
    const pmCreated = dateRangeCondition ? dateRangeCondition : { gte: rangeStart };

    const mttrQuery = rangeEnd
      ? this.prisma.$queryRaw`
          SELECT
            AVG(EXTRACT(EPOCH FROM ("completedAt" - "createdAt"))) as "mttrSeconds",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND ("status" IN ('COMPLETED', 'CLOSED') OR "completedAt" IS NOT NULL)
          AND "completedAt" >= ${rangeStart}
          AND "completedAt" <= ${rangeEnd}
          AND "deletedAt" IS NULL
        `
      : this.prisma.$queryRaw`
          SELECT
            AVG(EXTRACT(EPOCH FROM ("completedAt" - "createdAt"))) as "mttrSeconds",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND ("status" IN ('COMPLETED', 'CLOSED') OR "completedAt" IS NOT NULL)
          AND "completedAt" >= ${rangeStart}
          AND "deletedAt" IS NULL
        `;

    const mwtQuery = rangeEnd
      ? this.prisma.$queryRaw`
          SELECT
            AVG(EXTRACT(EPOCH FROM ("startDate" - "createdAt"))) as "mwtSeconds",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND "maintenanceType" != 'PREVENTIVE'
          AND "startDate" IS NOT NULL
          AND "createdAt" >= ${rangeStart}
          AND "createdAt" <= ${rangeEnd}
          AND "deletedAt" IS NULL
        `
      : this.prisma.$queryRaw`
          SELECT
            AVG(EXTRACT(EPOCH FROM ("startDate" - "createdAt"))) as "mwtSeconds",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND "maintenanceType" != 'PREVENTIVE'
          AND "startDate" IS NOT NULL
          AND "createdAt" >= ${rangeStart}
          AND "deletedAt" IS NULL
        `;

    // Round 1: everything that depends only on the filters
    const [
      totalWorkOrders,
      totalRequests,
      workOrderStatus,
      mttrRaw,
      mwtRaw,
      scheduledPMs,
      completedPMs,
      assets,
      lotoWOs,
      complianceCompletedWOs,
      assetBreakout,
      prevWorkOrdersCount,
      prevCompletedWOs,
      prevScheduledPMs,
      prevCompletedPMs,
      prevStartedWOs,
      prevLotoWOs,
    ] = await Promise.all([
      this.prisma.workOrder.count({ where: woWhere }),
      this.prisma.maintenanceRequest.count({ where: requestWhere }),
      this.prisma.workOrder.groupBy({ where: woWhere, by: ['status'], _count: true }),
      mttrQuery as Promise<any[]>,
      mwtQuery as Promise<any[]>,
      this.prisma.workOrder.count({
        where: { ...woWhere, maintenanceType: 'PREVENTIVE', createdAt: pmCreated },
      }),
      this.prisma.workOrder.count({
        where: {
          ...woWhere,
          maintenanceType: 'PREVENTIVE',
          status: { in: ['COMPLETED', 'CLOSED'] },
          createdAt: pmCreated,
        },
      }),
      this.prisma.asset.findMany({
        take: 10000,
        where: assetWhere,
        select: { totalDowntimeMinutes: true, createdAt: true },
      }),
      this.prisma.workOrder.findMany({
        take: 10000,
        where: { ...woWhere, requiresLOTO: true },
        select: { lotoVerified: true },
      }),
      this.prisma.workOrder.findMany({
        take: 10000,
        where: { ...woWhere, status: { in: ['COMPLETED', 'CLOSED'] } },
        select: {
          dueDate: true,
          completedAt: true,
          closedAt: true,
          updatedAt: true,
          completedOnTime: true,
          customFields: true,
        },
      }),
      this.prisma.workOrder.groupBy({
        where: { ...woWhere, assetId: { not: null }, totalCost: { gt: 0 } },
        by: ['assetId'],
        _sum: { totalCost: true },
        orderBy: { _sum: { totalCost: 'desc' } },
        take: 5,
      }),
      this.prisma.workOrder.count({ where: { ...woWhere, createdAt: prevCreated } }),
      this.prisma.workOrder.findMany({
        take: 10000,
        where: { ...woWhere, status: 'COMPLETED', completedAt: prevCreated },
        select: { createdAt: true, completedAt: true },
      }),
      this.prisma.workOrder.count({
        where: { ...woWhere, maintenanceType: 'PREVENTIVE', createdAt: prevCreated },
      }),
      this.prisma.workOrder.count({
        where: {
          ...woWhere,
          maintenanceType: 'PREVENTIVE',
          status: 'COMPLETED',
          createdAt: prevCreated,
        },
      }),
      this.prisma.workOrder.findMany({
        take: 10000,
        where: {
          ...woWhere,
          maintenanceType: { not: 'PREVENTIVE' },
          startDate: { not: null },
          createdAt: prevCreated,
        },
        select: { createdAt: true, startDate: true },
      }),
      this.prisma.workOrder.findMany({
        take: 10000,
        where: { ...woWhere, requiresLOTO: true, createdAt: prevCreated },
        select: { lotoVerified: true },
      }),
    ]);

    // Round 2: names for the top-cost assets
    const breakoutAssetIds = assetBreakout.map((b: any) => b.assetId).filter(Boolean);
    const breakoutAssets = breakoutAssetIds.length
      ? await this.prisma.asset.findMany({
          where: { id: { in: breakoutAssetIds } },
          select: { id: true, name: true },
        })
      : [];
    const assetNames = new Map(breakoutAssets.map((a: any) => [a.id, a.name]));

    const mttrHours =
      mttrRaw?.[0]?.totalCount > 0 ? Number(mttrRaw[0].mttrSeconds) / 3600 : 0;
    const mwtHours =
      mwtRaw?.[0]?.totalCount > 0 ? Number(mwtRaw[0].mwtSeconds) / 3600 : 0;

    const pmComplianceRate =
      scheduledPMs > 0 ? Number(((completedPMs / scheduledPMs) * 100).toFixed(1)) : 100;

    const lotoComplianceRate =
      lotoWOs.length > 0
        ? Number(
            (
              (lotoWOs.filter((w: any) => w.lotoVerified).length / lotoWOs.length) *
              100
            ).toFixed(1),
          )
        : 100;

    let totalUptimeMinutes = 0;
    let totalPossibleMinutes = 0;
    assets.forEach((asset: any) => {
      const ageMinutes = Math.max(
        0,
        Math.floor((Date.now() - new Date(asset.createdAt).getTime()) / 60000),
      );
      totalPossibleMinutes += ageMinutes;
      totalUptimeMinutes += ageMinutes - (asset.totalDowntimeMinutes || 0);
    });
    const assetAvailability =
      totalPossibleMinutes > 0
        ? Number(((totalUptimeMinutes / totalPossibleMinutes) * 100).toFixed(1))
        : 100;

    const compliantCount = complianceCompletedWOs.filter((wo: any) => {
      if (typeof wo.completedOnTime === 'boolean') return wo.completedOnTime;
      if (!wo.dueDate) return true;
      // A repair put under observation counts as done when the repair was done.
      const compDateRaw = wo.customFields?.repairDoneAt || wo.completedAt || wo.closedAt || wo.updatedAt;
      if (!compDateRaw) return false;
      return new Date(compDateRaw) <= new Date(wo.dueDate);
    }).length;
    const scheduleCompliance =
      complianceCompletedWOs.length > 0
        ? Number(((compliantCount / complianceCompletedWOs.length) * 100).toFixed(1))
        : 0;

    // Previous period values
    const prevRepairMs = prevCompletedWOs.reduce(
      (sum: number, wo: any) =>
        sum + (new Date(wo.completedAt).getTime() - new Date(wo.createdAt).getTime()),
      0,
    );
    const prevMTTRHours =
      prevCompletedWOs.length > 0 ? prevRepairMs / prevCompletedWOs.length / 3_600_000 : 0;
    const prevPmComplianceRate =
      prevScheduledPMs > 0 ? (prevCompletedPMs / prevScheduledPMs) * 100 : 100;
    const prevMWTHours = this.slaService.calculateMWT(prevStartedWOs as any);
    const prevLotoComplianceRate =
      prevLotoWOs.length > 0
        ? (prevLotoWOs.filter((w: any) => w.lotoVerified).length / prevLotoWOs.length) * 100
        : 100;

    const mwtRounded = Number(mwtHours.toFixed(2));

    return {
      overview: {
        totalWorkOrders,
        totalRequests,
        mttrHours: mttrHours.toFixed(2),
        mwtHours: mwtRounded,
        pmComplianceRate,
        lotoComplianceRate,
        assetAvailability,
        trends: {
          workOrders: calculateTrendString(totalWorkOrders, prevWorkOrdersCount),
          mttr: calculateTrendString(mttrHours, prevMTTRHours),
          loto: calculateTrendString(lotoComplianceRate, prevLotoComplianceRate, true),
          pm: calculateTrendString(pmComplianceRate, prevPmComplianceRate, true),
          mwt: calculateTrendString(mwtRounded, prevMWTHours),
        },
      },
      workOrderStatus,
      complianceMetrics: { scheduleCompliance },
      topAssetsByCost: assetBreakout.map((b: any) => ({
        name: assetNames.get(b.assetId) || 'Unknown',
        totalCost: Number(b._sum.totalCost || 0),
      })),
    };
  }

  async getDashboardStats(
    organizationId: string,
    filters?: any,
    userContext?: any,
  ) {
    const timezone = filters?.timezone || 'UTC';

    const assetWhere = this.buildWhere(organizationId, filters, userContext);
    const woWhere = this.buildWOWhere(organizationId, filters, userContext);
    const woWhereHistorical = this.buildWOWhere(
      organizationId,
      {
        ...filters,
        dateRange: undefined,
        dateCompletedFilters: undefined,
        dueDateFilters: undefined,
      },
      userContext,
    );
    const partWhere = this.buildPartWhere(organizationId, filters);

    const requestWhere = this.buildRequestWhere(organizationId, filters);
    const userWhere = { organizationId }; // Users are generally not filtered by asset/location for these counts
    const locationWhere = { organizationId, deletedAt: null };

    const dateRangeCondition = this.getDateRangeCondition(
      filters?.dateRange,
      timezone,
    );
    const rangeStart =
      dateRangeCondition?.gte ||
      fromZonedTime(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), timezone);
    const rangeEnd = dateRangeCondition?.lte;
    const thirtyDaysAgo = rangeStart;

    const [
      totalAssets,
      totalWorkOrders,
      totalRequests,
      totalUsers,
      totalLocations,
      orgData,
    ] = await Promise.all([
      this.prisma.asset.count({ where: assetWhere }),
      this.prisma.workOrder.count({ where: woWhere }),
      this.prisma.maintenanceRequest.count({ where: requestWhere }),
      this.prisma.userOrganization.count({ where: userWhere }),
      this.prisma.location.count({ where: locationWhere }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { defaultCurrency: true },
      }),
    ]);
    const currency = orgData?.defaultCurrency || 'USD';

    const workOrderStatus = await this.prisma.workOrder.groupBy({
      where: woWhere,
      by: ['status'],
      _count: true,
    });

    const assetStatus = await this.prisma.asset.groupBy({
      where: assetWhere,
      by: ['status'],
      _count: true,
    });

    // Phase 1 Upgrade: Database-level Aggregation for MTTR
    // Avoids fetching large datasets into Node.js memory
    const mttrRaw: any = rangeEnd
      ? await this.prisma.$queryRaw`
          SELECT 
            AVG(EXTRACT(EPOCH FROM ("completedAt" - "createdAt"))) as "mttrSeconds",
            COUNT(CASE WHEN "completedAt" <= "dueDate" THEN 1 END)::int as "onTimeCount",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND ("status" IN ('COMPLETED', 'CLOSED') OR "completedAt" IS NOT NULL)
          AND "completedAt" >= ${rangeStart}
          AND "completedAt" <= ${rangeEnd}
          AND "deletedAt" IS NULL
        `
      : await this.prisma.$queryRaw`
          SELECT 
            AVG(EXTRACT(EPOCH FROM ("completedAt" - "createdAt"))) as "mttrSeconds",
            COUNT(CASE WHEN "completedAt" <= "dueDate" THEN 1 END)::int as "onTimeCount",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND ("status" IN ('COMPLETED', 'CLOSED') OR "completedAt" IS NOT NULL)
          AND "completedAt" >= ${rangeStart}
          AND "deletedAt" IS NULL
        `;

    let mttrHours = 0;
    let onTimeCompletions = 0;

    if (mttrRaw && mttrRaw.length > 0 && mttrRaw[0].totalCount > 0) {
      mttrHours = Number(mttrRaw[0].mttrSeconds) / 3600;
      onTimeCompletions = Number(mttrRaw[0].onTimeCount) || 0;
    }
    const mttrHoursFormatted = mttrHours.toFixed(2);

    // Phase 1 Upgrade: Database-level Aggregation for MWT
    const mwtRaw: any = rangeEnd
      ? await this.prisma.$queryRaw`
          SELECT 
            AVG(EXTRACT(EPOCH FROM ("startDate" - "createdAt"))) as "mwtSeconds",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND "maintenanceType" != 'PREVENTIVE'
          AND "startDate" IS NOT NULL
          AND "createdAt" >= ${rangeStart}
          AND "createdAt" <= ${rangeEnd}
          AND "deletedAt" IS NULL
        `
      : await this.prisma.$queryRaw`
          SELECT 
            AVG(EXTRACT(EPOCH FROM ("startDate" - "createdAt"))) as "mwtSeconds",
            COUNT(id)::int as "totalCount"
          FROM "WorkOrder"
          WHERE "organizationId" = ${organizationId}
          AND "maintenanceType" != 'PREVENTIVE'
          AND "startDate" IS NOT NULL
          AND "createdAt" >= ${rangeStart}
          AND "deletedAt" IS NULL
        `;

    let mwtHoursNum = 0;
    if (mwtRaw && mwtRaw.length > 0 && mwtRaw[0].totalCount > 0) {
      mwtHoursNum = Number(mwtRaw[0].mwtSeconds) / 3600;
    }
    const mwtHours = mwtHoursNum.toFixed(2);

    // Reliability Trends for the last 6 months (MWT and MTTR)
    const last6MonthsReliability = [5, 4, 3, 2, 1, 0].map((i) => {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      return {
        name: date.toLocaleString('default', { month: 'short' }),
        start: new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0),
        end: new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999),
        mwtOrders: [] as any[],
        mttrOrders: [] as any[],
      };
    });

    const reliabilityHistoricalWOs = await this.prisma.workOrder.findMany({ take: 10000,
      where: {
        ...woWhereHistorical,
        deletedAt: null,
        OR: [
          {
            maintenanceType: { not: 'PREVENTIVE' },
            startDate: { not: null },
            createdAt: { gte: last6MonthsReliability[0].start },
          },
          {
            status: { in: ['COMPLETED', 'CLOSED'] },
            completedAt: { gte: last6MonthsReliability[0].start },
          },
        ],
      },
      select: {
        id: true,
        createdAt: true,
        startDate: true,
        completedAt: true,
        status: true,
        maintenanceType: true,
      },
    });

    reliabilityHistoricalWOs.forEach((wo: any) => {
      if (wo.maintenanceType !== 'PREVENTIVE' && wo.startDate) {
        const cDate = new Date(wo.createdAt);
        const m = last6MonthsReliability.find(
          (item) => cDate >= item.start && cDate <= item.end,
        );
        if (m) m.mwtOrders.push(wo);
      }
      if (wo.completedAt && (wo.status === 'COMPLETED' || wo.status === 'CLOSED')) {
        const compDate = new Date(wo.completedAt);
        const m = last6MonthsReliability.find(
          (item) => compDate >= item.start && compDate <= item.end,
        );
        if (m) m.mttrOrders.push(wo);
      }
    });

    const mwtTrend = last6MonthsReliability.map((m) => ({
      name: m.name,
      value: this.slaService.calculateMWT(m.mwtOrders as any),
    }));

    const mttrTrend = last6MonthsReliability.map((m) => ({
      name: m.name,
      value: this.slaService.calculateMTTR(m.mttrOrders as any),
    }));

    const currentMonthMTTR = mttrTrend[mttrTrend.length - 1]?.value || 0;
    const prevMonthMTTR = mttrTrend[mttrTrend.length - 2]?.value || 0;
    const mttrChangeHours = Number((currentMonthMTTR - prevMonthMTTR).toFixed(2));
    const mttrChangePercentage = prevMonthMTTR > 0
      ? Number((((currentMonthMTTR - prevMonthMTTR) / prevMonthMTTR) * 100).toFixed(1))
      : (currentMonthMTTR > 0 ? 100 : 0);

    // --- 1. PM Compliance Rate ---
    const [scheduledPMs, completedPMs] = await Promise.all([
      this.prisma.workOrder.count({
        where: {
          ...woWhere,
          maintenanceType: 'PREVENTIVE',
          createdAt: dateRangeCondition ? dateRangeCondition : { gte: rangeStart },
        },
      }),
      this.prisma.workOrder.count({
        where: {
          ...woWhere,
          maintenanceType: 'PREVENTIVE',
          status: { in: ['COMPLETED', 'CLOSED'] },
          createdAt: dateRangeCondition ? dateRangeCondition : { gte: rangeStart },
        },
      }),
    ]);
    const pmComplianceRate =
      scheduledPMs > 0 ? ((completedPMs / scheduledPMs) * 100).toFixed(1) : 100;

    // --- 2. Asset Availability (Uptime) ---
    const assets = await this.prisma.asset.findMany({ take: 10000, 
      where: assetWhere,
      select: {
        totalDowntimeMinutes: true,
        createdAt: true,
        id: true,
        name: true,
        category: true,
        categoryId: true,
        status: true,
        locationId: true,
        location: { select: { name: true } },
        purchasePrice: true,
        purchaseDate: true,
        warrantyExpiry: true,
        usefulLifeYears: true,
        placedInServiceDate: true,
        pmSchedules: { select: { id: true } },
      },
    });
    let totalUptimeMinutes = 0;
    let totalPossibleMinutes = 0;
    assets.forEach((asset: any) => {
      const ageMinutes = Math.max(0, Math.floor(
        (Date.now() - new Date(asset.createdAt).getTime()) / 60000,
      ));
      totalPossibleMinutes += ageMinutes;
      totalUptimeMinutes += ageMinutes - (asset.totalDowntimeMinutes || 0);
    });
    const assetAvailability =
      totalPossibleMinutes > 0
        ? ((totalUptimeMinutes / totalPossibleMinutes) * 100).toFixed(1)
        : 100;

    // --- 3. Inventory Value ---
    const inventoryParts = await this.prisma.part.findMany({ take: 10000, 
      where: partWhere,
      select: { quantity: true, cost: true },
    });
    const totalStockValue = inventoryParts.reduce(
      (acc: number, p: any) => acc + (p.quantity || 0) * (Number(p.cost) || 0),
      0,
    );

    // --- 4. WO Cost Breakdown ---
    const costs = await this.prisma.workOrder.aggregate({
      where: woWhere,
      _sum: { laborCost: true, partsCost: true, totalCost: true },
    });

    // --- 5. MTBF Calculation ---
    const totalFailures = await this.prisma.workOrder.count({
      where: {
        ...woWhere,
        maintenanceType: 'REACTIVE',
        createdAt: { gte: thirtyDaysAgo },
      },
    });
    const mttfHoursStr =
      totalFailures > 0
        ? (totalUptimeMinutes / 60 / totalFailures).toFixed(2)
        : '0.00';
    const mttfHours = parseFloat(mttfHoursStr);
    const mtbfHours = mttfHours + parseFloat(String(mttrHours));

    // --- 6. Parts Consumption Analytics (NEW) ---
    const topPartsByUsage = await this.prisma.workOrderPart.groupBy({
      where: {
        workOrder: { organizationId, createdAt: { gte: thirtyDaysAgo } },
      },
      by: ['partId'],
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 5,
    });

    const hydratedTopByUsage = await Promise.all(
      topPartsByUsage.map(async (item: any) => {
        const part = await this.prisma.part.findUnique({
          where: { id: item.partId },
          select: { name: true },
        });
        return {
          name: part?.name || 'Unknown',
          usage: item._sum.quantity,
          unit: 'pcs',
        };
      }),
    );

    const topPartsByCost = await this.prisma.workOrderPart.groupBy({
      where: {
        workOrder: { organizationId, createdAt: { gte: thirtyDaysAgo } },
      },
      by: ['partId'],
      _sum: { totalCost: true },
      orderBy: { _sum: { totalCost: 'desc' } },
      take: 5,
    });

    const hydratedTopByCost = await Promise.all(
      topPartsByCost.map(async (item: any) => {
        const part = await this.prisma.part.findUnique({
          where: { id: item.partId },
          select: { name: true },
        });
        return { name: part?.name || 'Unknown', cost: item._sum.totalCost };
      }),
    );

    const allPartsForStock = await this.prisma.part.findMany({ take: 10000, 
      where: { organizationId, deletedAt: null },
      select: { id: true, name: true, quantity: true, minQuantity: true },
    });

    const lowStockParts = allPartsForStock
      .filter((p: any) => (p.quantity || 0) <= (p.minQuantity || 0))
      .slice(0, 10);

    const lowStockCount = allPartsForStock.filter(
      (p: any) => (p.quantity || 0) <= (p.minQuantity || 0),
    ).length;

    const uniquePartsCount = await this.prisma.workOrderPart
      .groupBy({
        where: {
          workOrder: { organizationId, createdAt: { gte: thirtyDaysAgo } },
        },
        by: ['partId'],
      })
      .then((res: any[]) => res.length);

    // --- 7. Monthly Trend & Labor Trends (6-Month Historical Window) ---
    const nowTrend = new Date();
    const last6MonthsTrend = [5, 4, 3, 2, 1, 0].map((i) => {
      const d = new Date(nowTrend.getFullYear(), nowTrend.getMonth() - i, 1);
      return {
        month: d.toLocaleString('default', { month: 'short' }),
        start: new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0),
        end: new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999),
      };
    });
    const last3Months = last6MonthsTrend.slice(-3);

    const monthlyTrendWOs = await this.prisma.workOrder.findMany({ take: 10000,
      where: {
        ...woWhereHistorical,
        OR: [
          { createdAt: { gte: last6MonthsTrend[0].start, lte: last6MonthsTrend[last6MonthsTrend.length - 1].end } },
          { completedAt: { gte: last6MonthsTrend[0].start, lte: last6MonthsTrend[last6MonthsTrend.length - 1].end } },
          { closedAt: { gte: last6MonthsTrend[0].start, lte: last6MonthsTrend[last6MonthsTrend.length - 1].end } },
        ],
      },
      select: {
        id: true,
        createdAt: true,
        completedAt: true,
        closedAt: true,
        status: true,
        estimatedHours: true,
        actualHours: true,
        checklistId: true,
      },
    });

    const woIdsInTrend = monthlyTrendWOs.map((w: any) => w.id);
    const timeLogsInTrend = woIdsInTrend.length > 0 ? await this.prisma.workOrderTimeLog.findMany({ take: 10000,
      where: {
        workOrderId: { in: woIdsInTrend },
        createdAt: { gte: last6MonthsTrend[0].start, lte: last6MonthsTrend[last6MonthsTrend.length - 1].end },
      },
      select: {
        workOrderId: true,
        hoursLogged: true,
        createdAt: true,
      },
    }) : [];

    const monthlyTrend = last6MonthsTrend.map((m) => {
      let created = 0;
      let completed = 0;
      let withTaskList = 0;
      let estHoursSum = 0;
      let actHoursWoSum = 0;

      monthlyTrendWOs.forEach((wo: any) => {
        const cDate = new Date(wo.createdAt);
        if (cDate >= m.start && cDate <= m.end) {
          created += 1;
          estHoursSum += Number(wo.estimatedHours || 0);
        }
        const compDateRaw = wo.completedAt || wo.closedAt;
        if (compDateRaw && (wo.status === 'COMPLETED' || wo.status === 'CLOSED')) {
          const compDate = new Date(compDateRaw);
          if (compDate >= m.start && compDate <= m.end) {
            completed += 1;
            if (wo.checklistId) {
              withTaskList += 1;
            }
            actHoursWoSum += Number(wo.actualHours || 0);
          }
        }
      });

      let timeLogsSum = 0;
      timeLogsInTrend.forEach((tl: any) => {
        const tlDate = new Date(tl.createdAt);
        if (tlDate >= m.start && tlDate <= m.end) {
          timeLogsSum += Number(tl.hoursLogged || 0);
        }
      });

      const actualHours = Number(Math.max(actHoursWoSum, timeLogsSum).toFixed(1));
      const estimatedHours = Number(estHoursSum.toFixed(1));

      return {
        name: m.month,
        created,
        completed,
        withTaskList,
        actualHours,
        estimatedHours,
      };
    });

    // --- 8. Top Technicians & Locations (Single-Pass Aggregation with Team Support) ---
    const completedForLeaderboard = await this.prisma.workOrder.findMany({ take: 10000,
      where: { ...woWhere, status: { in: ['COMPLETED', 'CLOSED'] } },
      select: {
        id: true,
        assignedToId: true,
        assignedTo: {
          select: {
            id: true,
            user: { select: { name: true, firstName: true, lastName: true } },
          },
        },
        assignedTeamId: true,
        assignedTeam: { select: { id: true, name: true } },
        technicians: {
          select: {
            user: {
              select: {
                id: true,
                user: { select: { name: true, firstName: true, lastName: true } },
              },
            },
          },
        },
        locationId: true,
        location: { select: { id: true, name: true } },
      },
    });

    const techCountMap = new Map<string, { name: string; count: number; avatar: string; userOrgId?: string; isTeam?: boolean }>();
    const locCountMap = new Map<string, { name: string; count: number }>();

    completedForLeaderboard.forEach((wo: any) => {
      // Tech / Team Leaderboard
      if (wo.assignedTo) {
        const u = wo.assignedTo.user;
        const techName = u?.name || [u?.firstName, u?.lastName].filter(Boolean).join(' ') || 'Technician';
        const avatar = techName
          .split(' ')
          .map((n: string) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);
        const techKey = `user_${wo.assignedToId}`;
        if (!techCountMap.has(techKey)) {
          techCountMap.set(techKey, { name: techName, count: 0, avatar, userOrgId: wo.assignedToId });
        }
        techCountMap.get(techKey)!.count += 1;
      }

      if (wo.assignedTeam) {
        const techKey = `team_${wo.assignedTeamId}`;
        if (!techCountMap.has(techKey)) {
          techCountMap.set(techKey, { name: `Team: ${wo.assignedTeam.name}`, count: 0, avatar: 'T', isTeam: true });
        }
        techCountMap.get(techKey)!.count += 1;
      }

      if (wo.technicians && wo.technicians.length > 0) {
        wo.technicians.forEach((tRel: any) => {
          const tUserOrg = tRel.user;
          if (tUserOrg && tUserOrg.id !== wo.assignedToId) {
            const u = tUserOrg.user;
            const techName = u?.name || [u?.firstName, u?.lastName].filter(Boolean).join(' ') || 'Technician';
            const avatar = techName
              .split(' ')
              .map((n: string) => n[0])
              .join('')
              .toUpperCase()
              .slice(0, 2);
            const techKey = `user_${tUserOrg.id}`;
            if (!techCountMap.has(techKey)) {
              techCountMap.set(techKey, { name: techName, count: 0, avatar, userOrgId: tUserOrg.id });
            }
            techCountMap.get(techKey)!.count += 1;
          }
        });
      }

      // Location Leaderboard (only real assigned locations)
      if (wo.locationId && wo.location?.name) {
        const locKey = wo.locationId;
        const locName = wo.location.name;
        if (!locCountMap.has(locKey)) {
          locCountMap.set(locKey, { name: locName, count: 0 });
        }
        locCountMap.get(locKey)!.count += 1;
      }
    });

    const topTechnicians = Array.from(techCountMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const topLocations = Array.from(locCountMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // --- 10. Backlog ---
    const openWOs = await this.prisma.workOrder.findMany({ take: 10000, 
      where: { ...woWhere, status: { notIn: ['COMPLETED', 'CLOSED', 'CANCELLED'] } },
      select: {
        priority: true,
        maintenanceType: true,
        deferredUntilDate: true,
      },
    });

    const backlog = {
      priority: {
        CRITICAL: openWOs.filter((wo: any) => wo.priority === 'CRITICAL').length,
        HIGH: openWOs.filter((wo: any) => wo.priority === 'HIGH').length,
        MEDIUM: openWOs.filter((wo: any) => wo.priority === 'MEDIUM').length,
        LOW: openWOs.filter((wo: any) => wo.priority === 'LOW').length,
        NONE: openWOs.filter((wo: any) => wo.priority === 'NONE').length,
      },
      type: {
        PREVENTIVE: openWOs.filter(
          (wo: any) => wo.maintenanceType === 'PREVENTIVE',
        ).length,
        REACTIVE: openWOs.filter((wo: any) => wo.maintenanceType === 'REACTIVE')
          .length,
        OTHER: openWOs.filter(
          (wo: any) =>
            !['PREVENTIVE', 'REACTIVE'].includes(wo.maintenanceType),
        ).length,
      },
      deferred: openWOs.filter((wo: any) => !!wo.deferredUntilDate).length,
      total: openWOs.length,
    };

    // --- 11. Maintenance Type Mix ---
    const typeMixStats = await this.prisma.workOrder.groupBy({
      where: woWhere,
      by: ['maintenanceType'],
      _count: true,
    });

    const typeColorMap: Record<string, { label: string; color: string }> = {
      PREVENTIVE: { label: 'Preventive', color: '#4F46E5' },
      REACTIVE: { label: 'Reactive', color: '#F43F5E' },
      CORRECTIVE: { label: 'Corrective', color: '#F59E0B' },
      INSPECTION: { label: 'Inspection', color: '#10B981' },
      EMERGENCY: { label: 'Emergency', color: '#EF4444' },
      SAFETY: { label: 'Safety', color: '#06B6D4' },
      OTHER: { label: 'Other', color: '#8B5CF6' },
    };

    const typeMix = typeMixStats.map((stat: any) => {
      const typeKey = (stat.maintenanceType || 'OTHER').toUpperCase();
      const meta = typeColorMap[typeKey] || {
        label: stat.maintenanceType || 'Other',
        color: '#64748B',
      };
      return {
        name: meta.label,
        value: stat._count,
        color: meta.color,
      };
    }).sort((a, b) => b.value - a.value);

    // --- 12. Cost Overview & Trends ---
    // High-performance database-native aggregation for costs
    const costAgg = await this.prisma.workOrder.aggregate({
      where: woWhere,
      _sum: {
        laborCost: true,
        partsCost: true,
        additionalCost: true,
        totalCost: true,
      },
    });

    const labor = Number(Number(costAgg._sum.laborCost || 0).toFixed(2));
    const parts = Number(Number(costAgg._sum.partsCost || 0).toFixed(2));
    const other = Number(Number(costAgg._sum.additionalCost || 0).toFixed(2));
    const totalRecorded = Number(Number(costAgg._sum.totalCost || 0).toFixed(2));
    const total = Number(Math.max(totalRecorded, labor + parts + other).toFixed(2));

    const costStats = {
      labor,
      parts,
      other,
      total,
    };

    // Calculate weekly trend for the trailing 4 weeks (historical window)
    const fourWeeksAgo = new Date();
    fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28);
    fourWeeksAgo.setHours(0, 0, 0, 0);

    const trailingWOsForTrend = await this.prisma.workOrder.findMany({
      where: {
        ...woWhereHistorical,
        OR: [
          { createdAt: { gte: fourWeeksAgo } },
          { completedAt: { gte: fourWeeksAgo } },
        ],
      },
      select: {
        createdAt: true,
        completedAt: true,
        totalCost: true,
        laborCost: true,
        partsCost: true,
        additionalCost: true,
        isDowntimeEvent: true,
        downtimeMinutes: true,
      },
    });

    const nowCost = new Date();
    const weeklyCosts = [0, 1, 2, 3]
      .map((i) => {
        const start = new Date(nowCost.getFullYear(), nowCost.getMonth(), nowCost.getDate() - (i + 1) * 7, 0, 0, 0, 0);
        const end = new Date(nowCost.getFullYear(), nowCost.getMonth(), nowCost.getDate() - i * 7, 23, 59, 59, 999);

        const WOsInWeek = trailingWOsForTrend.filter((wo: any) => {
          const d = new Date(wo.completedAt || wo.createdAt);
          return d >= start && d <= end;
        });

        const downtimeWOsInWeek = WOsInWeek.filter((wo: any) => wo.isDowntimeEvent);
        const downtimeHours =
          downtimeWOsInWeek.reduce(
            (acc: number, wo: any) => acc + (wo.downtimeMinutes || 0),
            0,
          ) / 60;

        const totalWeekCost = WOsInWeek.reduce(
          (acc: number, wo: any) => {
            const explicit = Number(wo.totalCost || 0);
            const breakdown = Number(wo.laborCost || 0) + Number(wo.partsCost || 0) + Number(wo.additionalCost || 0);
            return acc + Math.max(explicit, breakdown);
          },
          0,
        );

        const startStr = start.toLocaleDateString('default', {
          month: 'short',
          day: 'numeric',
        });
        const endStr = end.toLocaleDateString('default', {
          month: 'short',
          day: 'numeric',
        });

        return {
          name: i === 0 ? 'This Week' : `${startStr} - ${endStr}`,
          cost: Number(totalWeekCost.toFixed(2)),
          avgCost: WOsInWeek.length > 0 ? Number((totalWeekCost / WOsInWeek.length).toFixed(2)) : 0,
          downtimeHours: Number(downtimeHours.toFixed(1)),
        };
      })
      .reverse();

    const totalPurchasePriceObj = await this.prisma.asset.aggregate({
      where: assetWhere,
      _sum: { purchasePrice: true, replacementCost: true },
    });
    const totalAssetVal = Number(
      totalPurchasePriceObj._sum.replacementCost ||
      totalPurchasePriceObj._sum.purchasePrice ||
      0
    );
    const totalPurchasePrice = totalAssetVal;
    const costAsPctOfRav =
      totalAssetVal > 0
        ? ((costStats.total / totalAssetVal) * 100).toFixed(2)
        : '0.00';

    // Breakouts (Batched lookups to eliminate N+1 queries, filtering out null associations)
    const assetBreakout = await this.prisma.workOrder.groupBy({
      where: { ...woWhere, assetId: { not: null }, totalCost: { gt: 0 } },
      by: ['assetId'],
      _sum: { totalCost: true },
      orderBy: { _sum: { totalCost: 'desc' } },
      take: 5,
    });

    const breakoutAssetIds = assetBreakout
      .map((item: any) => item.assetId)
      .filter(Boolean);

    const breakoutAssets =
      breakoutAssetIds.length > 0
        ? await this.prisma.asset.findMany({
            where: { id: { in: breakoutAssetIds } },
            select: { id: true, name: true },
          })
        : [];

    const breakoutAssetMap = new Map(
      breakoutAssets.map((a: any) => [a.id, a.name]),
    );

    const hydratedAssetBreakout = assetBreakout.map((item: any) => ({
      name: item.assetId ? breakoutAssetMap.get(item.assetId) || 'Unknown' : 'None',
      value: Number(item._sum.totalCost || 0),
    }));

    // Category Breakout with relational categoryId + fallback
    const categoryBreakout = await this.prisma.workOrder.groupBy({
      where: { ...woWhere, totalCost: { gt: 0 } },
      by: ['categoryId', 'category'],
      _sum: { totalCost: true },
      orderBy: { _sum: { totalCost: 'desc' } },
      take: 5,
    });

    const breakoutCategoryIds = categoryBreakout
      .map((item: any) => item.categoryId)
      .filter(Boolean);

    const breakoutCategories =
      breakoutCategoryIds.length > 0
        ? await this.prisma.category.findMany({
            where: { id: { in: breakoutCategoryIds } },
            select: { id: true, name: true },
          })
        : [];

    const breakoutCatMap = new Map(
      breakoutCategories.map((c: any) => [c.id, c.name]),
    );

    const hydratedCategoryBreakout = categoryBreakout.map((item: any) => ({
      name:
        (item.categoryId ? breakoutCatMap.get(item.categoryId) : null) ||
        item.category ||
        'Uncategorized',
      value: Number(item._sum.totalCost || 0),
    }));

    // Location Breakout (filtering out null location assignments)
    const locationBreakout = await this.prisma.workOrder.groupBy({
      where: { ...woWhere, locationId: { not: null }, totalCost: { gt: 0 } },
      by: ['locationId'],
      _sum: { totalCost: true },
      orderBy: { _sum: { totalCost: 'desc' } },
      take: 5,
    });

    const breakoutLocationIds = locationBreakout
      .map((item: any) => item.locationId)
      .filter(Boolean);

    const breakoutLocations =
      breakoutLocationIds.length > 0
        ? await this.prisma.location.findMany({
            where: { id: { in: breakoutLocationIds } },
            select: { id: true, name: true },
          })
        : [];

    const breakoutLocMap = new Map(
      breakoutLocations.map((l: any) => [l.id, l.name]),
    );

    const hydratedLocationBreakout = locationBreakout.map((item: any) => ({
      name: item.locationId ? breakoutLocMap.get(item.locationId) || 'Unknown' : 'None',
      value: Number(item._sum.totalCost || 0),
    }));

    const [reactiveCostAgg, preventiveCostAgg] = await Promise.all([
      this.prisma.workOrder.aggregate({
        where: { ...woWhere, maintenanceType: 'REACTIVE', totalCost: { gt: 0 } },
        _avg: { totalCost: true },
      }),
      this.prisma.workOrder.aggregate({
        where: { ...woWhere, maintenanceType: 'PREVENTIVE', totalCost: { gt: 0 } },
        _avg: { totalCost: true },
      }),
    ]);

    const avgCosts = {
      reactive: Number(Number(reactiveCostAgg._avg.totalCost || 0).toFixed(2)),
      preventive: Number(Number(preventiveCostAgg._avg.totalCost || 0).toFixed(2)),
      all: totalWorkOrders > 0 ? Number((costStats.total / totalWorkOrders).toFixed(2)) : 0,
    };

    // --- 13. Asset Downtime & Utilization ---
    const periodDays = Math.max(
      1,
      Math.round(
        ((rangeEnd ? rangeEnd.getTime() : Date.now()) - rangeStart.getTime()) /
          (1000 * 60 * 60 * 24),
      ),
    );
    const totalPeriodMinutes = periodDays * 24 * 60;
    const totalPossibleMinutesAll = assets.length * totalPeriodMinutes;
    const totalDowntimeMinsAll = assets.reduce(
      (acc: number, a: any) => acc + (a.totalDowntimeMinutes || 0),
      0,
    );
    const clampedTotalDowntime = Math.min(totalPossibleMinutesAll, totalDowntimeMinsAll);
    const overallUtilization =
      totalPossibleMinutesAll > 0
        ? Math.max(
            0,
            Math.min(
              100,
              Number(
                (
                  ((totalPossibleMinutesAll - clampedTotalDowntime) /
                    totalPossibleMinutesAll) *
                  100
                ).toFixed(1),
              ),
            ),
          ).toFixed(1)
        : '100.0';

    const operationalStatusStats = {
      operational: assets.filter((a) => a.status === 'OPERATIONAL').length,
      nonOperational: assets.filter((a) => a.status !== 'OPERATIONAL').length,
    };

    const sortedTopAssets = assets
      .sort(
        (a: any, b: any) =>
          (b.totalDowntimeMinutes || 0) - (a.totalDowntimeMinutes || 0),
      )
      .slice(0, 10);

    const topAssetIds = sortedTopAssets.map((a: any) => a.id);

    const [eventsByAsset, eventsFromDowntimeTable, costByAsset] = await Promise.all([
      topAssetIds.length > 0
        ? this.prisma.workOrder.groupBy({
            where: {
              assetId: { in: topAssetIds },
              isDowntimeEvent: true,
              createdAt: { gte: thirtyDaysAgo },
            },
            by: ['assetId'],
            _count: true,
          })
        : [],
      topAssetIds.length > 0
        ? this.prisma.downtimeEvent.groupBy({
            where: {
              assetId: { in: topAssetIds },
              startedAt: { gte: thirtyDaysAgo },
            },
            by: ['assetId'],
            _count: true,
          })
        : [],
      topAssetIds.length > 0
        ? this.prisma.workOrder.groupBy({
            where: {
              assetId: { in: topAssetIds },
              status: { in: ['COMPLETED', 'CLOSED'] },
              organizationId,
            },
            by: ['assetId'],
            _sum: { totalCost: true },
          })
        : [],
    ]);

    const eventsMap = new Map<string, number>();
    eventsByAsset.forEach((e: any) => eventsMap.set(e.assetId, (eventsMap.get(e.assetId) || 0) + e._count));
    eventsFromDowntimeTable.forEach((e: any) => eventsMap.set(e.assetId, (eventsMap.get(e.assetId) || 0) + e._count));

    const costMap = new Map<string, number>();
    costByAsset.forEach((c: any) =>
      costMap.set(c.assetId, Number(c._sum?.totalCost || 0)),
    );

    const topAssetsDowntime = sortedTopAssets.map((a: any) => {
      const eventsCount = eventsMap.get(a.id) || 0;
      const maintenanceCost = costMap.get(a.id) || 0;
      const assetDowntimeMins = a.totalDowntimeMinutes || 0;
      const clampedDowntimeMins = Math.min(totalPeriodMinutes, assetDowntimeMins);
      const utilization =
        totalPeriodMinutes > 0
          ? Math.max(
              0,
              Math.min(
                100,
                Number(
                  (
                    ((totalPeriodMinutes - clampedDowntimeMins) /
                      totalPeriodMinutes) *
                    100
                  ).toFixed(1),
                ),
              ),
            ).toFixed(1)
          : '100.0';

      return {
        id: a.id,
        name: a.name,
        location: a.location?.name || 'Unassigned',
        status: a.status || 'OPERATIONAL',
        downtimeHours: (assetDowntimeMins / 60).toFixed(1),
        events: eventsCount,
        utilization,
        maintenanceCost,
      };
    });

    const locationUtilData = (
      await Promise.all(
        (
          await this.prisma.location.findMany({ take: 10000, 
            where: { organizationId, deletedAt: null },
            select: { id: true, name: true },
          })
        ).map(async (loc: any) => {
          const locAssets = assets.filter((a) => a.locationId === loc.id);
          if (locAssets.length === 0) return null;
          const locPossible = locAssets.length * totalPeriodMinutes;
          const locDowntime = locAssets.reduce(
            (acc: number, a: any) => acc + (a.totalDowntimeMinutes || 0),
            0,
          );
          const clampedLocDowntime = Math.min(locPossible, locDowntime);
          return {
            name: loc.name,
            value: Math.max(
              0,
              Math.min(
                100,
                Number(
                  (((locPossible - clampedLocDowntime) / locPossible) * 100).toFixed(1),
                ),
              ),
            ),
          };
        }),
      )
    ).filter(Boolean);

    // Resolve category names from Category relation or category string with fallback
    const catRelIds = [
      ...new Set(assets.map((a: any) => a.categoryId).filter(Boolean)),
    ];
    const categoryRecords =
      catRelIds.length > 0
        ? await this.prisma.category.findMany({
            where: { id: { in: catRelIds } },
            select: { id: true, name: true },
          })
        : [];
    const catRelMap = new Map(
      categoryRecords.map((c: any) => [c.id, c.name]),
    );

    const assetsWithCategory = assets.map((a: any) => {
      const resolved =
        (a.categoryId ? catRelMap.get(a.categoryId) : null) ||
        (a.category && a.category.trim() ? a.category.trim() : 'General');
      return { ...a, resolvedCategory: resolved };
    });

    const distinctCategoryNames = [
      ...new Set(assetsWithCategory.map((a: any) => a.resolvedCategory)),
    ];

    const categoryUtilData = distinctCategoryNames.map((cat) => {
      const catAssets = assetsWithCategory.filter(
        (a) => a.resolvedCategory === cat,
      );
      const catPossible = catAssets.length * totalPeriodMinutes;
      const catDowntime = catAssets.reduce(
        (acc: number, a: any) => acc + (a.totalDowntimeMinutes || 0),
        0,
      );
      const clampedCatDowntime = Math.min(catPossible, catDowntime);
      return {
        name: cat,
        value: Math.max(
          0,
          Math.min(
            100,
            Number(
              (((catPossible - clampedCatDowntime) / catPossible) * 100).toFixed(1),
            ),
          ),
        ),
      };
    });

    const last7DaysUtil = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - i));
      return {
        dateStr: date.toISOString().split('T')[0],
        name: date.toLocaleDateString(undefined, { weekday: 'short' }),
        downtimeMins: 0,
        events: 0,
      };
    });

    const [dailyDowntimeWOs, dailyDowntimeEvents] = await Promise.all([
      this.prisma.workOrder.findMany({ take: 10000, 
        where: {
          ...woWhere,
          isDowntimeEvent: true,
          createdAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          },
        },
        select: { createdAt: true, downtimeMinutes: true },
      }),
      this.prisma.downtimeEvent.findMany({ take: 10000,
        where: {
          organizationId,
          startedAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          },
        },
        select: { startedAt: true, durationMinutes: true },
      }),
    ]);

    dailyDowntimeWOs.forEach((wo: any) => {
      const woDateStr = new Date(wo.createdAt).toISOString().split('T')[0];
      const day = last7DaysUtil.find((d) => d.dateStr === woDateStr);
      if (day) {
        day.downtimeMins += wo.downtimeMinutes || 0;
        day.events += 1;
      }
    });

    dailyDowntimeEvents.forEach((ev: any) => {
      const evDateStr = new Date(ev.startedAt).toISOString().split('T')[0];
      const day = last7DaysUtil.find((d) => d.dateStr === evDateStr);
      if (day) {
        day.downtimeMins += ev.durationMinutes || 0;
        day.events += 1;
      }
    });

    const totalAssetsCount = assets.length || 1;
    const possibleMinsPerDay = totalAssetsCount * 24 * 60;

    const utilizationOverTime = last7DaysUtil.map((d) => {
      const uptime = possibleMinsPerDay - Math.min(possibleMinsPerDay, d.downtimeMins);
      const value = Math.max(
        0,
        Math.min(100, Number(((uptime / possibleMinsPerDay) * 100).toFixed(1))),
      );
      return {
        name: d.name,
        value,
      };
    });

    const downtimeHistory = last7DaysUtil.map((d) => ({
      name: d.name,
      events: d.events,
    }));

    // --- 14. Adoption Metrics (Optimized, Single-Pass & Zero N+1) ---
    const wosHealth = await this.prisma.workOrder.findMany({ take: 10000, 
      where: woWhere,
      select: {
        id: true,
        category: true,
        categoryId: true,
        dueDate: true,
        assetId: true,
        locationId: true,
        checklistId: true,
        status: true,
        maintenanceType: true,
        completedAt: true,
        completedOnTime: true,
        customFields: true,
      },
    });

    const totalWOsCreated = wosHealth.length;
    const completedWOs = wosHealth.filter((w: any) => w.status === 'COMPLETED' || w.status === 'CLOSED');
    const totalWOsCompleted = completedWOs.length;

    // Finished = when the repair was done (before any observation period), else completion.
    const finishedAt = (w: any) => w.customFields?.repairDoneAt || w.completedAt;
    const adoptionOnTimeCount = completedWOs.filter((w: any) => {
      if (w.completedOnTime === false) return false;
      if (w.completedOnTime === true) return true;
      if (!w.dueDate) return true;
      if (finishedAt(w) && w.dueDate) return new Date(finishedAt(w)) <= new Date(w.dueDate);
      return true;
    }).length;
    // Against the first date set, before any re-planning (how good the first guess was).
    const originalOnTimeCount = completedWOs.filter((w: any) => {
      const first = w.customFields?.originalDueDate || w.dueDate;
      if (!first) return true;
      const done = finishedAt(w);
      return done ? new Date(done) <= new Date(first) : true;
    }).length;

    const completionPercentage =
      totalWOsCreated > 0
        ? Math.min(100, Math.max(0, (totalWOsCompleted / totalWOsCreated) * 100)).toFixed(1)
        : '0.0';
    const onTimePercentage =
      totalWOsCompleted > 0
        ? Math.min(100, Math.max(0, (adoptionOnTimeCount / totalWOsCompleted) * 100)).toFixed(1)
        : '0.0';
    const onTimeOriginalPercentage =
      totalWOsCompleted > 0
        ? Math.min(100, Math.max(0, (originalOnTimeCount / totalWOsCompleted) * 100)).toFixed(1)
        : '0.0';

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const [authActiveUsers, recentTimeLogUsers] = await Promise.all([
      this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          user: {
            OR: [
              { lastActiveAt: { gte: sevenDaysAgo } },
              { lastLoginAt: { gte: sevenDaysAgo } },
              { updatedAt: { gte: sevenDaysAgo } },
            ],
          },
        },
        select: { id: true },
      }),
      this.prisma.workOrderTimeLog.findMany({
        where: {
          workOrder: { organizationId },
          createdAt: { gte: sevenDaysAgo },
        },
        select: { userId: true },
        distinct: ['userId'],
      }),
    ]);

    const activeUserOrgIds = new Set<string>([
      ...authActiveUsers.map((u: any) => u.id),
      ...recentTimeLogUsers.map((t: any) => t.userId).filter(Boolean),
    ]);
    const activeUsersCount = activeUserOrgIds.size;

    const totalWOsWithTime = await this.prisma.workOrder.count({
      where: { ...woWhere, timeLogs: { some: {} } },
    });
    const percentWithTime = totalWOsCreated > 0
      ? Math.min(100, Math.max(0, (totalWOsWithTime / totalWOsCreated) * 100)).toFixed(1)
      : '0.0';

    // Group actual time logs by worker (single query, zero N+1)
    const timeLogsByWorker = await this.prisma.workOrderTimeLog.groupBy({
      where: {
        workOrder: { organizationId, deletedAt: null },
        ...(dateRangeCondition ? { createdAt: dateRangeCondition } : {}),
      },
      by: ['userId'],
      _sum: { hoursLogged: true },
      _count: { workOrderId: true },
      orderBy: { _sum: { hoursLogged: 'desc' } },
      take: 10,
    });

    let workerTable: any[] = [];
    if (timeLogsByWorker.length > 0) {
      const userOrgIds = timeLogsByWorker.map((t: any) => t.userId).filter(Boolean);
      const userOrgs = userOrgIds.length > 0
        ? await this.prisma.userOrganization.findMany({
            where: { id: { in: userOrgIds } },
            include: { user: { select: { name: true, firstName: true, lastName: true } } },
          })
        : [];
      const userOrgMap = new Map(
        userOrgs.map((uo: any) => [
          uo.id,
          uo.user?.name || [uo.user?.firstName, uo.user?.lastName].filter(Boolean).join(' ') || 'Technician',
        ]),
      );

      const lastLogs = userOrgIds.length > 0
        ? await this.prisma.workOrderTimeLog.findMany({
            where: { userId: { in: userOrgIds } },
            distinct: ['userId'],
            orderBy: { createdAt: 'desc' },
            select: { userId: true, createdAt: true },
          })
        : [];
      const lastLogMap = new Map(lastLogs.map((l: any) => [l.userId, l.createdAt]));

      workerTable = timeLogsByWorker.map((item: any) => {
        const name = userOrgMap.get(item.userId) || 'Technician';
        const lastDate = lastLogMap.get(item.userId);
        const lastLogged = lastDate
          ? new Date(lastDate).toLocaleDateString('default', { month: 'short', day: 'numeric' })
          : 'Never';
        const totalTime = Math.round(Number(item._sum?.hoursLogged || 0) * 100) / 100;
        return {
          name,
          lastLogged,
          totalTime,
          woCount: item._count?.workOrderId || 0,
        };
      });
    } else {
      // Fallback to top assigned technicians if no logs recorded yet
      workerTable = topTechnicians
        .filter((t: any) => !t.isTeam)
        .slice(0, 5)
        .map((t: any) => ({
          name: t.name,
          lastLogged: 'Never',
          totalTime: 0,
          woCount: t.count,
        }));
    }

    const adoptionStats = {
      health: {
        completionPercentage,
        onTimePercentage,
        onTimeOriginalPercentage,
        pieCharts: {
          hasCategory: {
            yes: wosHealth.filter((w: any) => !!w.category || !!w.categoryId).length,
            no: wosHealth.filter((w: any) => !w.category && !w.categoryId).length,
          },
          hasDueDate: {
            yes: wosHealth.filter((w: any) => !!w.dueDate).length,
            no: wosHealth.filter((w: any) => !w.dueDate).length,
          },
          hasAsset: {
            yes: wosHealth.filter((w: any) => !!w.assetId).length,
            no: wosHealth.filter((w: any) => !w.assetId).length,
          },
          hasLocation: {
            yes: wosHealth.filter((w: any) => !!w.locationId).length,
            no: wosHealth.filter((w: any) => !w.locationId).length,
          },
        },
      },
      pmHealth: {
        reactiveVsRecurring: {
          reactive: wosHealth.filter(
            (w: any) => w.maintenanceType !== 'PREVENTIVE',
          ).length,
          recurring: wosHealth.filter(
            (w: any) => w.maintenanceType === 'PREVENTIVE',
          ).length,
        },
        assetCoverage: {
          covered: assets.filter((a: any) => a.pmSchedules?.length > 0).length,
          notCovered: assets.filter((a: any) => !a.pmSchedules?.length).length,
        },
      },
      userAdoption: {
        activeUsersLast7Days: activeUsersCount,
        requestVolume: await Promise.all(
          last6MonthsTrend.map(async (m) => ({
            name: m.month,
            value: await this.prisma.maintenanceRequest.count({
              where: {
                organizationId,
                createdAt: { gte: m.start, lte: m.end },
              },
            }),
          })),
        ),
      },
      timeReport: {
        percentWithTime,
        workerTable,
      },
      availableLocations: await this.prisma.location.findMany({ take: 10000, 
        where: { organizationId, deletedAt: null },
        select: { id: true, name: true },
      }),
    };

    // Calculate Compliance Metrics
    const filterCategories = filters?.categories
      ? Array.isArray(filters.categories)
        ? filters.categories
        : [filters.categories]
      : null;
    const locations = filters?.locations
      ? Array.isArray(filters.locations)
        ? filters.locations
        : [filters.locations]
      : null;
    const assetsFilter = filters?.assets
      ? Array.isArray(filters.assets)
        ? filters.assets
        : [filters.assets]
      : null;
    const teamsFilter = filters?.teams
      ? Array.isArray(filters.teams)
        ? filters.teams
        : [filters.teams]
      : null;
    const type =
      filters?.type && filters.type !== 'any value' ? filters.type : null;

    const complianceCompletedWOs = await this.prisma.workOrder.findMany({ take: 10000, 
      where: { ...woWhere, status: { in: ['COMPLETED', 'CLOSED'] } },
      select: {
        id: true,
        dueDate: true,
        completedAt: true,
        closedAt: true,
        updatedAt: true,
        completedOnTime: true,
        priority: true,
        estimatedHours: true,
        actualHours: true,
      },
    });

    const compliantCount = complianceCompletedWOs.filter((wo: any) => {
      if (typeof wo.completedOnTime === 'boolean') {
        return wo.completedOnTime;
      }
      if (!wo.dueDate) return true;
      const compDateRaw = wo.completedAt || wo.closedAt || wo.updatedAt;
      if (!compDateRaw) return false;
      return new Date(compDateRaw) <= new Date(wo.dueDate);
    }).length;

    const priorityCounts = complianceCompletedWOs.reduce(
      (acc: any, wo: any) => {
        const p = wo.priority || 'NONE';
        acc[p] = (acc[p] || 0) + 1;
        return acc;
      },
      {},
    );

    const nowCompliance = new Date();
    const last6MonthsCompliance = [0, 1, 2, 3, 4, 5].map((i) => {
      const targetMonthDate = new Date(nowCompliance.getFullYear(), nowCompliance.getMonth() - (5 - i), 1);
      const year = targetMonthDate.getFullYear();
      const month = targetMonthDate.getMonth();
      return {
        name: targetMonthDate.toLocaleString('default', { month: 'short' }),
        start: new Date(year, month, 1, 0, 0, 0, 0),
        end: new Date(year, month + 1, 0, 23, 59, 59, 999),
        total: 0,
        compliant: 0,
      };
    });

    const completedWOsFor6Months = await this.prisma.workOrder.findMany({ take: 10000, 
      where: {
        ...woWhereHistorical,
        status: { in: ['COMPLETED', 'CLOSED'] },
        OR: [
          { completedAt: { gte: last6MonthsCompliance[0].start } },
          { completedAt: null, closedAt: { gte: last6MonthsCompliance[0].start } },
          { completedAt: null, closedAt: null, updatedAt: { gte: last6MonthsCompliance[0].start } },
        ],
      },
      select: {
        completedAt: true,
        closedAt: true,
        updatedAt: true,
        dueDate: true,
        completedOnTime: true,
      },
    });

    completedWOsFor6Months.forEach((wo: any) => {
      const compDateRaw = wo.completedAt || wo.closedAt || wo.updatedAt;
      if (!compDateRaw) return;
      const compDate = new Date(compDateRaw);
      const isCompliant = typeof wo.completedOnTime === 'boolean'
        ? wo.completedOnTime
        : (!wo.dueDate || compDate <= new Date(wo.dueDate));
      const month = last6MonthsCompliance.find(
        (m) => compDate >= m.start && compDate <= m.end,
      );
      if (month) {
        month.total++;
        if (isCompliant) {
          month.compliant++;
        }
      }
    });

    const complianceMonthlyTrend = last6MonthsCompliance.map((m) => ({
      name: m.name,
      rate:
        m.total > 0 ? Number(((m.compliant / m.total) * 100).toFixed(1)) : 0,
    }));

    const complianceWoActualHoursSum = complianceCompletedWOs.reduce(
      (sum: number, wo: any) => sum + (Number(wo.actualHours) || 0),
      0,
    );
    const complianceTimeLogsSum =
      (
        await this.prisma.workOrderTimeLog.aggregate({
          where: {
            workOrder: { ...woWhere, status: { in: ['COMPLETED', 'CLOSED'] } },
          },
          _sum: { hoursLogged: true },
        })
      )._sum?.hoursLogged?.toNumber() || 0;
    const actualHoursTotal = Number(Math.max(complianceWoActualHoursSum, complianceTimeLogsSum).toFixed(2));

    const estimatedHoursTotal = complianceCompletedWOs.reduce(
      (sum: number, wo: any) => sum + (Number(wo.estimatedHours) || 0),
      0,
    );

    const complianceMetrics = {
      summary: {
        total: complianceCompletedWOs.length,
        compliant: compliantCount,
        nonCompliant: complianceCompletedWOs.length - compliantCount,
        rate:
          complianceCompletedWOs.length > 0
            ? ((compliantCount / complianceCompletedWOs.length) * 100).toFixed(
                1,
              )
            : '0.0',
      },
      byPriority: Object.entries(priorityCounts).map(([name, value]) => ({
        name,
        value,
      })),
      scheduleCompliance: Number(
        complianceCompletedWOs.length > 0
          ? ((compliantCount / complianceCompletedWOs.length) * 100).toFixed(1)
          : 0,
      ),
      monthlyTrend: complianceMonthlyTrend,
      hoursToPlanning: {
        estimated: Number(estimatedHoursTotal.toFixed(1)),
        actual: actualHoursTotal,
      },
      availableLocations: await this.prisma.location.findMany({ take: 10000, 
        where: { organizationId, deletedAt: null },
        select: { id: true, name: true },
      }),
      availableCategories: await this.prisma.category.findMany({ take: 10000, 
        where: { organizationId, type: 'WORK_ORDER' },
        select: { id: true, name: true },
      }),
      availableAssets: await this.prisma.asset.findMany({ take: 10000, 
        where: { organizationId, deletedAt: null },
        select: { id: true, name: true },
      }),
      availableAssetCategories: await this.prisma.category.findMany({ take: 10000, 
        where: { organizationId, type: 'ASSET' },
        select: { id: true, name: true },
      }),
      availableTeams: await this.prisma.team.findMany({ take: 10000, 
        where: { organizationId, deletedAt: null },
        select: { id: true, name: true },
      }),
      availableUsers: await this.prisma.userOrganization.findMany({ take: 10000, 
        where: { organizationId },
        select: { id: true, user: { select: { name: true } } },
      }),
    };

    // --- Status Report Data ---
    // Filter by createdAt if specified (e.g., last 30 days by default if not provided, but usually analytics are for a period)
    const statusReportWOs = await this.prisma.workOrder.findMany({ take: 10000, 
      where: woWhere,
      select: {
        id: true,
        workOrderNo: true,
        title: true,
        status: true,
        priority: true,
        category: true,
        categoryId: true,
        categoryRef: { select: { id: true, name: true } },
        createdAt: true,
        completedAt: true,
        closedAt: true,
        updatedAt: true,
        dueDate: true,
        estimatedHours: true,
        actualHours: true,
        assignedToId: true,
        assignedTo: {
          include: {
            user: { select: { name: true, firstName: true, lastName: true } },
          },
        },
        assignedTeamId: true,
        assignedTeam: { select: { id: true, name: true } },
        assetId: true,
        asset: { select: { id: true, name: true } },
      },
    });

    const statusCounts = statusReportWOs.reduce((acc: any, wo: any) => {
      acc[wo.status] = (acc[wo.status] || 0) + 1;
      return acc;
    }, {});

    const getCompletionDate = (wo: any) => {
      if (wo.completedAt) return new Date(wo.completedAt);
      if (wo.closedAt) return new Date(wo.closedAt);
      if (wo.updatedAt) return new Date(wo.updatedAt);
      return null;
    };

    const completedInReport = statusReportWOs.filter(
      (wo: any) => wo.status === 'COMPLETED' || wo.status === 'CLOSED',
    );
    const compliantInReport = completedInReport.filter((wo: any) => {
      if (!wo.dueDate) return true;
      const compDate = getCompletionDate(wo);
      return compDate ? compDate <= new Date(wo.dueDate) : false;
    });

    let totalCycleTimeMs = 0;
    let validCycleCount = 0;
    completedInReport.forEach((wo: any) => {
      const compDate = getCompletionDate(wo);
      const createDate = new Date(wo.createdAt);
      if (compDate && !isNaN(compDate.getTime()) && !isNaN(createDate.getTime())) {
        totalCycleTimeMs += Math.max(0, compDate.getTime() - createDate.getTime());
        validCycleCount += 1;
      }
    });
    const avgCycleTimeDays =
      validCycleCount > 0
        ? Number(
            (
              totalCycleTimeMs /
              validCycleCount /
              (1000 * 60 * 60 * 24)
            ).toFixed(2),
          )
        : 0;

    // Helper for consistent worker name resolution (handles Users and Teams)
    const resolveWorkerName = (wo: any) =>
      wo.assignedTo?.user?.name ||
      [wo.assignedTo?.user?.firstName, wo.assignedTo?.user?.lastName]
        .filter(Boolean)
        .join(' ') ||
      (wo.assignedTeam?.name ? `Team: ${wo.assignedTeam.name}` : 'Unassigned');

    // Work Remaining by Worker (exclude finished and cancelled work orders)
    const incompleteWOs = statusReportWOs.filter(
      (wo: any) =>
        wo.status !== 'COMPLETED' &&
        wo.status !== 'CLOSED' &&
        wo.status !== 'CANCELLED',
    );

    // --- Work Order Aging & Remaining Work Logic (O(N) Single-Pass) ---
    const now = new Date();
    let totalAgeMs = 0;
    let oldestAgeDays = 0;
    let oldestWorkOrder: any = null;

    const brackets = {
      under7: { label: '0-7 Days', count: 0 },
      between8and30: { label: '8-30 Days', count: 0 },
      between31and90: { label: '31-90 Days', count: 0 },
      over90: { label: '90+ Days', count: 0 },
    };

    const workerMap = new Map();
    const assetMap = new Map();

    incompleteWOs.forEach((wo: any) => {
      const ageMs = Math.max(0, now.getTime() - new Date(wo.createdAt).getTime());
      const ageDays = ageMs / (1000 * 60 * 60 * 24);
      totalAgeMs += ageMs;

      if (ageDays >= oldestAgeDays) {
        oldestAgeDays = ageDays;
        oldestWorkOrder = {
          id: wo.id,
          workOrderNo: wo.workOrderNo,
          title: wo.title,
          ageDays: Number(ageDays.toFixed(1)),
          status: wo.status,
          createdAt: wo.createdAt,
        };
      }

      // Categorize into standard CMMS aging brackets
      if (ageDays <= 7) {
        brackets.under7.count += 1;
      } else if (ageDays <= 30) {
        brackets.between8and30.count += 1;
      } else if (ageDays <= 90) {
        brackets.between31and90.count += 1;
      } else {
        brackets.over90.count += 1;
      }

      // Aggregate Worker Backlog & Age
      const workerName = resolveWorkerName(wo);
      if (!workerMap.has(workerName)) {
        workerMap.set(workerName, {
          name: workerName,
          count: 0,
          estimatedHours: 0,
          totalAgeMs: 0,
        });
      }
      const wData = workerMap.get(workerName);
      wData.count += 1;
      wData.estimatedHours = Number(
        (wData.estimatedHours + Number(wo.estimatedHours || 0)).toFixed(2),
      );
      wData.totalAgeMs += ageMs;

      // Aggregate Asset Backlog & Age (keyed by assetId to prevent name collisions)
      const assetKey = wo.assetId || '__unassigned__';
      const assetDisplayName = wo.asset?.name || 'Unassigned Equipment';
      if (!assetMap.has(assetKey)) {
        assetMap.set(assetKey, {
          id: wo.assetId || null,
          name: assetDisplayName,
          isUnassigned: !wo.assetId,
          count: 0,
          totalAgeMs: 0,
        });
      }
      const aData = assetMap.get(assetKey);
      aData.count += 1;
      aData.totalAgeMs += ageMs;
    });

    const workRemaining = Array.from(workerMap.values()).map((w) => ({
      name: w.name,
      count: w.count,
      estimatedHours: w.estimatedHours,
    }));

    const woActualHoursSum = statusReportWOs
      .reduce(
        (acc: Prisma.Decimal, wo: any) =>
          acc.plus(new Prisma.Decimal(wo.actualHours || 0)),
        new Prisma.Decimal(0),
      )
      .toNumber();

    const timeLogsSum = statusReportWOs.length > 0 ? (
      await this.prisma.workOrderTimeLog.aggregate({
        where: { workOrderId: { in: statusReportWOs.map((w: any) => w.id) } },
        _sum: { hoursLogged: true },
      })
    )._sum?.hoursLogged?.toNumber() || 0 : 0;

    // --- Work Order Analysis Aggregations (Single-pass O(N)) ---
    const assigneeMap = new Map();
    const woPriorityCounts: Record<string, number> = {};
    const categoryCounts: Record<string, number> = {};

    statusReportWOs.forEach((wo: any) => {
      // By Assignee
      const workerName = resolveWorkerName(wo);
      if (!assigneeMap.has(workerName)) {
        assigneeMap.set(workerName, { name: workerName, count: 0, completed: 0, open: 0 });
      }
      const aEntry = assigneeMap.get(workerName);
      aEntry.count += 1;
      if (wo.status === 'COMPLETED' || wo.status === 'CLOSED') {
        aEntry.completed += 1;
      } else if (wo.status !== 'CANCELLED') {
        aEntry.open += 1;
      }

      // By Priority
      const p = wo.priority || 'MEDIUM';
      woPriorityCounts[p] = (woPriorityCounts[p] || 0) + 1;

      // By Category
      const catName = wo.categoryRef?.name || wo.category || 'Uncategorized';
      categoryCounts[catName] = (categoryCounts[catName] || 0) + 1;
    });

    const workByAssignee = Array.from(assigneeMap.values()).sort((a, b) => b.count - a.count);
    const workOrderByPriority = Object.entries(woPriorityCounts).map(([name, value]) => ({
      name,
      value,
    }));
    const workOrderByCategory = Object.entries(categoryCounts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    const statusReport = {
      summary: {
        total: statusReportWOs.length,
        completed: completedInReport.length,
        compliant: compliantInReport.length,
        nonCompliant: Math.max(0, completedInReport.length - compliantInReport.length),
        complianceRate:
          completedInReport.length > 0
            ? Number(((compliantInReport.length / completedInReport.length) * 100).toFixed(1))
            : 0,
        avgCycleTimeDays: Number(avgCycleTimeDays),
      },
      workOrderStatus: Object.entries(statusCounts).map(([name, value]) => ({
        name,
        value,
      })),
      workRemaining,
      workByAssignee,
      byPriority: workOrderByPriority,
      byCategory: workOrderByCategory,
      totals: {
        estimatedHours: statusReportWOs
          .reduce(
            (acc: Prisma.Decimal, wo: any) =>
              acc.plus(new Prisma.Decimal(wo.estimatedHours || 0)),
            new Prisma.Decimal(0),
          )
          .toNumber(),
        actualHours: Math.max(woActualHoursSum, timeLogsSum),
      },
    };

    const avgAgeDays =
      incompleteWOs.length > 0
        ? Number((totalAgeMs / incompleteWOs.length / (1000 * 60 * 60 * 24)).toFixed(1))
        : 0;

    const workerAging = Array.from(workerMap.values())
      .map((w) => ({
        name: w.name,
        count: w.count,
        estimatedHours: w.estimatedHours,
        avgAge:
          w.count > 0
            ? Number((w.totalAgeMs / w.count / (1000 * 60 * 60 * 24)).toFixed(1))
            : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const assetAging = Array.from(assetMap.values())
      .map((a) => ({
        id: a.id,
        name: a.name,
        isUnassigned: a.isUnassigned,
        count: a.count,
        avgAge:
          a.count > 0
            ? Number((a.totalAgeMs / a.count / (1000 * 60 * 60 * 24)).toFixed(1))
            : 0,
      }))
      .sort((a, b) => {
        if (a.isUnassigned && !b.isUnassigned) return 1;
        if (!a.isUnassigned && b.isUnassigned) return -1;
        return b.count - a.count;
      })
      .slice(0, 10);

    const agingBuckets = [
      {
        range: '0-7 Days',
        category: 'Fresh',
        count: brackets.under7.count,
        percentage:
          incompleteWOs.length > 0
            ? Number(((brackets.under7.count / incompleteWOs.length) * 100).toFixed(1))
            : 0,
      },
      {
        range: '8-30 Days',
        category: 'Aging',
        count: brackets.between8and30.count,
        percentage:
          incompleteWOs.length > 0
            ? Number(((brackets.between8and30.count / incompleteWOs.length) * 100).toFixed(1))
            : 0,
      },
      {
        range: '31-90 Days',
        category: 'Delayed',
        count: brackets.between31and90.count,
        percentage:
          incompleteWOs.length > 0
            ? Number(((brackets.between31and90.count / incompleteWOs.length) * 100).toFixed(1))
            : 0,
      },
      {
        range: '90+ Days',
        category: 'Critical',
        count: brackets.over90.count,
        percentage:
          incompleteWOs.length > 0
            ? Number(((brackets.over90.count / incompleteWOs.length) * 100).toFixed(1))
            : 0,
      },
    ];

    // --- 15. Time & Cost (NEW) ---
    const timeAndCostWOs = await this.prisma.workOrder.findMany({ take: 10000, 
      where: { ...woWhere, status: { in: ['COMPLETED', 'CLOSED'] } },
      select: {
        id: true,
        actualHours: true,
        partsCost: true,
        laborCost: true,
        additionalCost: true,
        totalCost: true,
        completedAt: true,
        assetId: true,
        asset: { select: { name: true } },
      },
    });

    const timeAndCostTimeLogsSum = timeAndCostWOs.length > 0 ? (
      await this.prisma.workOrderTimeLog.aggregate({
        where: { workOrderId: { in: timeAndCostWOs.map((w: any) => w.id) } },
        _sum: { hoursLogged: true },
      })
    )._sum?.hoursLogged?.toNumber() || 0 : 0;

    const timeAndCostWOsHoursSum = timeAndCostWOs
      .reduce(
        (acc: Prisma.Decimal, wo: any) =>
          acc.plus(new Prisma.Decimal(wo.actualHours || 0)),
        new Prisma.Decimal(0),
      )
      .toNumber();

    const tcSummary = {
      hoursWorked: Math.max(timeAndCostWOsHoursSum, timeAndCostTimeLogsSum),
      partCost: timeAndCostWOs
        .reduce(
          (acc: Prisma.Decimal, wo: any) =>
            acc.plus(new Prisma.Decimal(wo.partsCost || 0)),
          new Prisma.Decimal(0),
        )
        .toNumber(),
      laborCost: timeAndCostWOs
        .reduce(
          (acc: Prisma.Decimal, wo: any) =>
            acc.plus(new Prisma.Decimal(wo.laborCost || 0)),
          new Prisma.Decimal(0),
        )
        .toNumber(),
      additionalCost: timeAndCostWOs
        .reduce(
          (acc: Prisma.Decimal, wo: any) =>
            acc.plus(new Prisma.Decimal(wo.additionalCost || 0)),
          new Prisma.Decimal(0),
        )
        .toNumber(),
      totalCost: timeAndCostWOs
        .reduce(
          (acc: Prisma.Decimal, wo: any) =>
            acc.plus(new Prisma.Decimal(wo.totalCost || 0)),
          new Prisma.Decimal(0),
        )
        .toNumber(),
    };

    // Worker Time aggregation from TimeLogs
    const workerTimeLogs = await this.prisma.workOrderTimeLog.findMany({ take: 10000, 
      where: {
        workOrder: { ...woWhere, status: { in: ['COMPLETED', 'CLOSED'] } },
      },
      include: {
        user: { include: { user: { select: { name: true } } } },
      },
    });

    const workerTimeMap = new Map();
    workerTimeLogs.forEach((log: any) => {
      const workerId = log.userId;
      const workerName = log.user?.user?.name || 'Unknown';
      if (!workerTimeMap.has(workerId)) {
        workerTimeMap.set(workerId, {
          id: workerId,
          name: workerName,
          workOrders: new Set(),
          time: new Prisma.Decimal(0),
          cost: new Prisma.Decimal(0),
        });
      }
      const entry = workerTimeMap.get(workerId);
      entry.workOrders.add(log.workOrderId);
      entry.time = entry.time.plus(new Prisma.Decimal(log.hoursLogged || 0));
      entry.cost = entry.cost.plus(new Prisma.Decimal(log.totalCost || 0));
    });

    const workerTime = Array.from(workerTimeMap.values())
      .map((w) => ({
        id: w.id,
        name: w.name,
        workOrders: w.workOrders.size,
        time: w.time.toFixed(2),
        cost: w.cost.toFixed(2),
      }))
      .sort((a, b) => parseFloat(b.time) - parseFloat(a.time));

    // Cost Trends (Monthly - using woWhereHistorical so 3-month window is preserved)
    const costTrendsWOs = await this.prisma.workOrder.findMany({ take: 10000, 
      where: {
        ...woWhereHistorical,
        status: { in: ['COMPLETED', 'CLOSED'] },
        completedAt: { gte: last3Months[0].start },
      },
      select: {
        partsCost: true,
        laborCost: true,
        additionalCost: true,
        completedAt: true,
      },
    });

    const costTrends = await Promise.all(
      last3Months.map(async (m) => {
        const wosInMonth = costTrendsWOs.filter((wo: any) => {
          const d = new Date(wo.completedAt);
          return d >= m.start && d <= m.end;
        });
        return {
          name: m.month,
          parts: wosInMonth
            .reduce(
              (acc: Prisma.Decimal, wo: any) =>
                acc.plus(new Prisma.Decimal(wo.partsCost || 0)),
              new Prisma.Decimal(0),
            )
            .toNumber(),
          additional: wosInMonth
            .reduce(
              (acc: Prisma.Decimal, wo: any) =>
                acc.plus(new Prisma.Decimal(wo.additionalCost || 0)),
              new Prisma.Decimal(0),
            )
            .toNumber(),
          labor: wosInMonth
            .reduce(
              (acc: Prisma.Decimal, wo: any) =>
                acc.plus(new Prisma.Decimal(wo.laborCost || 0)),
              new Prisma.Decimal(0),
            )
            .toNumber(),
        };
      }),
    );

    // Hours per Asset
    const assetTimeMap = new Map();
    timeAndCostWOs.forEach((wo: any) => {
      const hours = Number(wo.actualHours || 0);
      if (wo.assetId && hours > 0) {
        const assetName = wo.asset?.name || 'Unknown Asset';
        const current = assetTimeMap.get(assetName) || new Prisma.Decimal(0);
        assetTimeMap.set(
          assetName,
          current.plus(new Prisma.Decimal(hours)),
        );
      }
    });

    const hoursPerAsset = Array.from(assetTimeMap.entries())
      .map(([name, value]) => ({
        name,
        value: Number(value.toFixed(2)),
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    // --- Meter Readings ---
    const meterWhere = this.buildMeterWhere(organizationId, filters);
    const meterReadings = await this.prisma.meterReading.findMany({ 
      where: meterWhere,
      include: {
        meter: {
          include: {
            asset: {
              include: { categoryRef: true },
            },
            location: true,
            category: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    console.log(
      `[AnalyticsService] Meter readings found for org ${organizationId}:`,
      meterReadings.length,
    );

    const meterStats = await this.prisma.meterReading.aggregate({
      where: meterWhere,
      _avg: { value: true },
      _max: { value: true },
      _min: { value: true },
    });

    // --- Useful Life Data ---
    const usefulLifeAssets = await this.prisma.asset.findMany({ take: 10000, 
      where: assetWhere,
      select: {
        id: true,
        name: true,
        purchasePrice: true,
        purchaseDate: true,
        warrantyExpiry: true,
        usefulLifeYears: true,
        placedInServiceDate: true,
        createdAt: true,
        _count: {
          select: {
            workOrders: {
              where: { status: { not: 'COMPLETED' } },
            },
          },
        },
      },
    });

    // Metadata for FilterBar
    const [
      availableLocations,
      availableCategories,
      availableAssetCategories,
      availablePartCategories,
      availableAssets,
      availableWorkers,
      availableTeams,
      availableMeters,
      availableMeterCategories,
    ] = await Promise.all([
      this.prisma.location.findMany({ take: 10000, 
        where: { organizationId, deletedAt: null },
        select: { id: true, name: true },
      }),
      this.prisma.category.findMany({ take: 10000, 
        where: { organizationId, type: 'WORK_ORDER' },
        select: { id: true, name: true },
      }),
      this.prisma.category.findMany({ take: 10000, 
        where: { organizationId, type: 'ASSET' },
        select: { id: true, name: true },
      }),
      this.prisma.category.findMany({ take: 10000, 
        where: { organizationId, type: 'PART' },
        select: { id: true, name: true },
      }),
      this.prisma.asset.findMany({ take: 10000, 
        where: { organizationId, deletedAt: null },
        select: { id: true, name: true },
      }),
      this.prisma.userOrganization.findMany({ take: 10000, 
        where: { organizationId },
        select: { id: true, user: { select: { name: true } } },
      }),
      this.prisma.team.findMany({ take: 10000, 
        where: { organizationId, deletedAt: null },
        select: { id: true, name: true },
      }),
      this.prisma.meter.findMany({ take: 10000, 
        where: { organizationId },
        select: { id: true, name: true },
      }),
      this.prisma.category.findMany({ take: 10000, 
        where: { organizationId, type: 'METER' },
        select: { id: true, name: true },
      }),
    ]);

    // --- RCA Analytics ---
    const rcaBreakout = await this.prisma.workOrder.findMany({ take: 10000,
      where: {
        ...woWhere,
        deletedAt: null,
        status: { in: ['COMPLETED', 'CLOSED'] },
        OR: [
          { rootCause: { not: null } },
          { problemCode: { not: null } },
          { failureCodeId: { not: null } },
        ],
      },
      select: {
        rootCause: true,
        problemCode: true,
        failureCode: { select: { name: true, code: true } },
      },
    });

    const rcaMap = new Map<string, number>();
    rcaBreakout.forEach((wo: any) => {
      const cause =
        wo.rootCause ||
        wo.failureCode?.name ||
        wo.problemCode ||
        'Unspecified Failure';
      rcaMap.set(cause, (rcaMap.get(cause) || 0) + 1);
    });

    const rca = Array.from(rcaMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    // --- LOTO Compliance ---
    const lotoWOs = await this.prisma.workOrder.findMany({ take: 10000, 
      where: { ...woWhere, requiresLOTO: true },
      select: { lotoVerified: true },
    });
    const lotoComplianceRate =
      lotoWOs.length > 0
        ? (
            (lotoWOs.filter((w: any) => w.lotoVerified).length /
              lotoWOs.length) *
            100
          ).toFixed(1)
        : 100;

    // --- Previous Period Trends Calculation ---
    const periodDuration = Date.now() - thirtyDaysAgo.getTime();
    const prevPeriodStart = new Date(thirtyDaysAgo.getTime() - periodDuration);
    const prevPeriodEnd = thirtyDaysAgo;

    const prevWoWhere = {
      ...woWhere,
      createdAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
    };

    const [
      prevWorkOrdersCount,
      prevCompletedWOs,
      prevScheduledPMs,
      prevCompletedPMs,
      prevStartedWOs,
      prevLotoWOs,
    ] = await Promise.all([
      this.prisma.workOrder.count({ where: prevWoWhere }),
      this.prisma.workOrder.findMany({ take: 10000, 
        where: {
          ...woWhere,
          status: 'COMPLETED',
          completedAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
        },
        select: { createdAt: true, completedAt: true },
      }),
      this.prisma.workOrder.count({
        where: {
          ...woWhere,
          maintenanceType: 'PREVENTIVE',
          createdAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
        },
      }),
      this.prisma.workOrder.count({
        where: {
          ...woWhere,
          maintenanceType: 'PREVENTIVE',
          status: 'COMPLETED',
          createdAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
        },
      }),
      this.prisma.workOrder.findMany({ take: 10000, 
        where: {
          ...woWhere,
          maintenanceType: { not: 'PREVENTIVE' },
          startDate: { not: null },
          createdAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
        },
        select: { createdAt: true, startDate: true },
      }),
      this.prisma.workOrder.findMany({ take: 10000, 
        where: {
          ...woWhere,
          requiresLOTO: true,
          createdAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
        },
        select: { lotoVerified: true },
      }),
    ]);

    let prevTotalRepairTimeMs = 0;
    prevCompletedWOs.forEach((wo: any) => {
      const start = new Date(wo.createdAt).getTime();
      const end = new Date(wo.completedAt).getTime();
      prevTotalRepairTimeMs += end - start;
    });
    const prevMTTRHours =
      prevCompletedWOs.length > 0
        ? prevTotalRepairTimeMs / prevCompletedWOs.length / (1000 * 60 * 60)
        : 0;

    const prevPmComplianceRate =
      prevScheduledPMs > 0 ? (prevCompletedPMs / prevScheduledPMs) * 100 : 100;
    const prevMWTHours = this.slaService.calculateMWT(prevStartedWOs);
    const prevLotoComplianceRate =
      prevLotoWOs.length > 0
        ? (prevLotoWOs.filter((w: any) => w.lotoVerified).length /
            prevLotoWOs.length) *
          100
        : 100;

    const trends = {
      workOrders: calculateTrendString(totalWorkOrders, prevWorkOrdersCount),
      mttr: calculateTrendString(Number(mttrHours), prevMTTRHours),
      loto: calculateTrendString(
        Number(lotoComplianceRate),
        prevLotoComplianceRate,
        true,
      ),
      pm: calculateTrendString(
        Number(pmComplianceRate),
        prevPmComplianceRate,
        true,
      ),
      mwt: calculateTrendString(Number(mwtHours), prevMWTHours),
    };

    // --- 16. Real-time Parts Analytics ---
    const workOrderParts = await this.prisma.workOrderPart.findMany({ take: 10000, 
      where: {
        workOrder: woWhere,
      },
      include: {
        part: {
          include: {
            location: true,
          },
        },
      },
    });

    const partsMap = new Map();
    let totalPartsConsumedVal = 0;
    let totalConsumptionCostVal = new Prisma.Decimal(0);

    workOrderParts.forEach((wop: any) => {
      const partId = wop.partId;
      const quantity = new Prisma.Decimal(wop.quantity || 0).toNumber();
      const cost = new Prisma.Decimal(wop.totalCost || 0);

      totalPartsConsumedVal += quantity;
      totalConsumptionCostVal = totalConsumptionCostVal.plus(cost);

      if (!partsMap.has(partId)) {
        partsMap.set(partId, {
          id: partId,
          name: wop.part?.name || 'Unknown Part',
          partNumber: wop.part?.partNumber || '',
          location: wop.part?.location?.name || 'N/A',
          currentQuantity: wop.part?.quantity || 0,
          unitPrice: new Prisma.Decimal(
            wop.unitCost || wop.part?.cost || 0,
          ).toNumber(),
          consumedQuantity: 0,
          trend: 0,
        });
      }

      const item = partsMap.get(partId);
      item.consumedQuantity += quantity;
    });

    const partsConsumptionItems = Array.from(partsMap.values());

    const partsTrendsMap = new Map<string, number>();
    workOrderParts.forEach((wop: any) => {
      const dateStr = new Date(wop.createdAt).toISOString().split('T')[0];
      const cost = new Prisma.Decimal(wop.totalCost || 0).toNumber();
      partsTrendsMap.set(dateStr, (partsTrendsMap.get(dateStr) || 0) + cost);
    });

    const partsTrends = Array.from(partsTrendsMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, cost]) => {
        const d = new Date(date);
        return {
          date: d.toLocaleDateString('default', {
            month: 'short',
            day: 'numeric',
          }),
          cost,
        };
      });

    // --- Parts Inventory Data (Current Snapshot) ---
    const allParts = await this.prisma.part.findMany({ take: 10000, 
      where: partWhere,
      include: { location: true },
    });

    const inventoryItems = allParts.map((p: any) => ({
      id: p.id,
      name: p.name,
      partNumber: p.partNumber,
      location: p.location?.name,
      quantity: p.quantity || 0,
      cost: p.cost || 0,
      totalValue: new Prisma.Decimal(p.quantity || 0)
        .mul(new Prisma.Decimal(p.cost || 0))
        .toNumber(),
      maxQuantity: p.maxQuantity || 100,
    }));

    const totalInventoryValue = inventoryItems.reduce(
      (sum: number, item: any) => sum + item.totalValue,
      0,
    );
    const itemsOnHandCount = inventoryItems.reduce(
      (sum: number, item: any) => sum + item.quantity,
      0,
    );

    // --- 17. Real-time Requests Analytics ---
    const closedRequests = await this.prisma.maintenanceRequest.findMany({ take: 10000, 
      where: {
        ...this.buildRequestWhere(organizationId, filters),
        status: { in: ['CLOSED', 'CANCELLED', 'RESOLVED'] },
      },
      select: { createdAt: true, updatedAt: true },
    });

    let totalRequestCycleTimeMs = 0;
    closedRequests.forEach((req: any) => {
      totalRequestCycleTimeMs +=
        new Date(req.updatedAt).getTime() - new Date(req.createdAt).getTime();
    });

    const requestAvgCycleTimeDays =
      closedRequests.length > 0
        ? Number(
            (
              totalRequestCycleTimeMs /
              closedRequests.length /
              (1000 * 60 * 60 * 24)
            ).toFixed(1),
          )
        : 0;

    const requestCycleTimeTrend = await Promise.all(
      last3Months.map(async (m) => {
        const reqsInMonth = closedRequests.filter((req: any) => {
          const d = new Date(req.updatedAt);
          return d >= m.start && d <= m.end;
        });

        let monthTotalMs = 0;
        reqsInMonth.forEach((req: any) => {
          monthTotalMs +=
            new Date(req.updatedAt).getTime() -
            new Date(req.createdAt).getTime();
        });

        const avgDays =
          reqsInMonth.length > 0
            ? Number(
                (
                  monthTotalMs /
                  reqsInMonth.length /
                  (1000 * 60 * 60 * 24)
                ).toFixed(1),
              )
            : 0;

        return {
          name: m.month,
          value: avgDays,
        };
      }),
    );

    const stats: any = {
      metadata: {
        availableLocations: availableLocations || [],
        availableCategories: availableCategories || [],
        availableAssetCategories: availableAssetCategories || [],
        availablePartCategories: availablePartCategories || [],
        availableAssets: availableAssets || [],
        availableWorkers:
          availableWorkers
            ?.map((w: any) => ({ id: w.id, name: w.user?.name }))
            .filter((w: any) => !!w.name) || [],
        availableTeams: availableTeams || [],
        availableMeters: availableMeters || [],
        availableMeterCategories: availableMeterCategories || [],
        availablePriorities: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'NONE'],
        availableMaintenanceTypes: [
          'PREVENTIVE',
          'REACTIVE',
          'INSPECTION',
          'SAFETY',
          'CORRECTIVE',
          'EMERGENCY',
          'OTHER',
        ],
      },
      assets: usefulLifeAssets.map((a) => ({
        ...a,
        incompleteWorkOrdersCount: a._count.workOrders,
      })),
      meterReadings,
      meterStats: {
        avg: meterStats._avg.value || 0,
        max: meterStats._max.value || 0,
        min: meterStats._min.value || 0,
      },
      topAssetsByCost: hydratedAssetBreakout.map((item) => ({
        name: item.name,
        totalCost: Number(item.value),
      })),
      overview: {
        totalAssets,
        totalWorkOrders,
        totalRequests,
        totalUsers,
        totalLocations,
        mttrHours: mttrHoursFormatted,
        mwtHours: Number(mwtHours),
        mttfHours: Number(mttfHours),
        mtbfHours: Number(mtbfHours),
        pmComplianceRate: Number(pmComplianceRate),
        lotoComplianceRate: Number(lotoComplianceRate),
        assetAvailability: Number(assetAvailability),
        totalStockValue: Number(totalStockValue.toFixed(2)),
        totalCosts: costs._sum.totalCost || 0,
        totalPartsCost: costStats.parts,
        uniquePartsCount,
        lowStockCount,
        trends,
      },
      workOrderStatus,
      assetStatus,
      teamPerformance: {
        monthlyTrend,
        topTechnicians,
        topLocations,
        typeMix,
        backlog,
      },
      costMaintenance: {
        currency,
        stats: costStats,
        weeklyTrend: weeklyCosts,
        breakouts: {
          asset: hydratedAssetBreakout,
          category: hydratedCategoryBreakout,
          location: hydratedLocationBreakout,
        },
        avgCosts,
        totalPurchasePrice,
        costAsPctOfRav,
      },
      assetDowntime: {
        status: {
          utilization: overallUtilization,
          operational: operationalStatusStats.operational,
          nonOperational: operationalStatusStats.nonOperational,
        },
        topAssets: topAssetsDowntime,
        locationUtilization: locationUtilData || [],
        categoryUtilization: categoryUtilData || [],
        utilizationOverTime,
        downtimeHistory,
      },
      adoptionMetrics: adoptionStats,
      complianceMetrics,
      reliability: {
        mttr: Number(Number(mttrHours).toFixed(2)),
        mwt: Number(Number(mwtHours).toFixed(2)),
        mwtTrend,
        mttrTrend,
        mttrChangeHours,
        mttrChangePercentage,
        mttf: Number(Number(mttfHours).toFixed(2)),
        mtbf: Number(Number(mtbfHours).toFixed(2)),
        availability: Number(assetAvailability),
        rca,
      },
      statusReport,
      woAging: {
        count: incompleteWOs.length,
        avgAge: Number(avgAgeDays),
        oldestWorkOrder,
        agingBuckets,
        assignedWorkers: workerAging,
        assets: assetAging,
      },
      workOrderAnalysis: {
        summary: {
          total: statusReportWOs.length,
          completed: completedInReport.length,
          compliant: compliantInReport.length,
          nonCompliant: Math.max(0, completedInReport.length - compliantInReport.length),
          complianceRate:
            completedInReport.length > 0
              ? Number(((compliantInReport.length / completedInReport.length) * 100).toFixed(1))
              : 0,
          avgCycleTimeDays: Number(avgCycleTimeDays),
        },
        byAssignee: workByAssignee,
        byPriority: workOrderByPriority,
        byCategory: workOrderByCategory,
        compliance: [
          { name: 'Compliant', value: compliantInReport.length },
          { name: 'Non-Compliant', value: Math.max(0, completedInReport.length - compliantInReport.length) },
        ].filter((item) => item.value > 0),
        completionTrend: monthlyTrend,
        laborHourTrend: monthlyTrend,
        financials: {
          totalCost: costStats.total || 0,
          avgCost: avgCosts.all || 0,
          currency: currency || 'USD',
        },
      },
      timeAndCost: {
        summary: tcSummary,
        workerTime,
        costTrends,
        hoursPerAsset,
      },
      parts: {
        totalConsumptionCost: totalConsumptionCostVal.toNumber(),
        totalPartsConsumed: totalPartsConsumedVal,
        consumptionItems: partsConsumptionItems,
        trends: partsTrends,
        inventoryItems,
        totalInventoryValue,
        itemsOnHandCount,
      },
      requests: {
        approvedCount: await this.prisma.maintenanceRequest.count({
          where: {
            ...this.buildRequestWhere(organizationId, filters),
            status: {
              in: [
                'ALLOCATED',
                'UNDER_OBSERVATION',
                'PARTIALLY_CLOSED',
                'RESOLVED',
                'CLOSED',
              ],
            },
          },
        }),
        declinedCount: await this.prisma.maintenanceRequest.count({
          where: {
            ...this.buildRequestWhere(organizationId, filters),
            status: { in: ['CANCELLED'] },
          },
        }),
        pendingCount: await this.prisma.maintenanceRequest.count({
          where: {
            ...this.buildRequestWhere(organizationId, filters),
            status: { in: ['TO_ACKNOWLEDGE', 'TO_ALLOCATE'] },
          },
        }),
        byPriority: (
          await this.prisma.maintenanceRequest.groupBy({
            where: this.buildRequestWhere(organizationId, filters),
            by: ['priority'],
            _count: true,
          })
        ).map((p: any) => ({ name: p.priority, value: p._count })),
        avgCycleTime: requestAvgCycleTimeDays,
        cycleTimeTrend: requestCycleTimeTrend,
      },

      userLoginReport: (
        await this.prisma.userOrganization.findMany({ take: 10000, 
          where: { organizationId },
          include: {
            user: true,
            role: true,
          },
        })
      ).map((uo: any) => ({
        name: uo.user?.firstName + ' ' + uo.user?.lastName,
        email: uo.user?.email,
        id: uo.userId.slice(-8).toUpperCase(),
        jobTitle: uo.jobTitle || 'n/a',
        lastLogin: uo.user?.lastLogin
          ? new Date(uo.user.lastLogin).toISOString().split('T')[0]
          : 'N/A',
        accountType: uo.role?.name || 'Member',
      })),
      assetAuditLog: await Promise.all(
        (
          await this.prisma.auditLog.findMany({ 
            where: {
              organizationId,
              model: 'Asset',
              ...(this.toArr(filters?.assets) && this.toArr(filters?.assets)!.length > 0
                ? { entityId: { in: this.toArr(filters?.assets)! } }
                : {}),
              ...(this.getDateRangeCondition(filters?.dateRange, timezone)
                ? {
                    createdAt: this.getDateRangeCondition(
                      filters.dateRange,
                      timezone,
                    ),
                  }
                : {}),
            },
            include: { user: true },
            orderBy: { createdAt: 'desc' },
            take: 200,
          })
        ).map(async (log: any) => {
          const asset = await this.prisma.asset.findUnique({
            where: { id: log.entityId },
            select: { name: true },
          });
          return {
            assetName:
              asset?.name || 'Asset #' + log.entityId.slice(-6).toUpperCase(),
            action: log.action,
            userName: log.user
              ? log.user.firstName + ' ' + log.user.lastName
              : 'System',
            field: Object.keys(log.newData || {}).join(', ') || '-',
            oldValue: JSON.stringify(log.oldData),
            newValue: JSON.stringify(log.newData),
            date: new Date(log.createdAt).toLocaleString(),
          };
        }),
      ),
    };

    return stats;
  }

  private buildWhere(organizationId: string, filters?: any, userContext?: any) {
    const timezone = filters?.timezone || 'UTC';
    const where: any = { organizationId, deletedAt: null };

    const elevatedRoles = [
      'OWNER',
      'ADMIN',
      'ADMINISTRATOR',
      'LIMITED_ADMIN',
      'SUPER_ADMIN',
      'SYSTEM_ADMIN',
      'SYSTEM_ADMIN_ROLE',
      'MANAGER',
      'MAINTENANCE_MANAGER',
      'MAINTENANCE MANAGER',
    ];
    const userRole = userContext?.role ? String(userContext.role).toUpperCase() : '';
    const hasElevatedRole = elevatedRoles.includes(userRole) || userContext?.systemRole === 'SUPER_ADMIN';
    const hasAllOrAnalyticsPerm =
      userContext?.permissions &&
      (userContext.permissions.includes('ALL') ||
        userContext.permissions.includes('analytics.read') ||
        userContext.permissions.includes('assets.read_all'));
    const isPrivileged = hasElevatedRole || hasAllOrAnalyticsPerm;

    if (userContext && !isPrivileged) {
      // Technicians without read_all or analytics permissions
    }
    if (filters) {
      const locs = this.toArr(filters.locations);
      if (locs) where.locationId = { in: locs };

      const assetCats = this.toArr(filters.assetCategory);
      if (assetCats) {
        where.OR = [
          { categoryId: { in: assetCats } },
          { category: { in: assetCats } },
        ];
      }

      const assets = this.toArr(filters.assets);
      if (assets) where.id = { in: assets };

      // Asset Status Filter
      if (filters.assetStatus === 'is archived')
        where.deletedAt = { not: null };
      else if (filters.assetStatus === 'is active') where.deletedAt = null;

      // Warranty Date Filter
      if (
        filters.warrantyDate &&
        !['is any value', 'any value', 'ALL', 'all'].includes(filters.warrantyDate)
      ) {
        const dateCondition = this.getDateRangeCondition(
          filters.warrantyDate,
          timezone,
        );
        if (dateCondition) where.warrantyExpiry = dateCondition;
      }
    }
    return where;
  }

  private toArr = (v: any): any[] | null => {
    if (!v) return null;
    const arr = Array.isArray(v) ? v : [v];
    return arr.length > 0 ? arr : null;
  };

  private buildWOWhere(
    organizationId: string,
    filters?: any,
    userContext?: any,
  ) {
    const timezone = filters?.timezone || 'UTC';
    const where: any = { organizationId, deletedAt: null };

    const AND: any[] = [];
    
    // RBAC Security Enforcement
    const elevatedRoles = [
      'OWNER',
      'ADMIN',
      'ADMINISTRATOR',
      'LIMITED_ADMIN',
      'SUPER_ADMIN',
      'SYSTEM_ADMIN',
      'SYSTEM_ADMIN_ROLE',
      'MANAGER',
      'MAINTENANCE_MANAGER',
      'MAINTENANCE MANAGER',
    ];

    const userRole = userContext?.role ? String(userContext.role).toUpperCase() : '';
    const hasElevatedRole = elevatedRoles.includes(userRole) || userContext?.systemRole === 'SUPER_ADMIN';

    const hasAllOrAnalyticsPerm =
      userContext?.permissions &&
      (userContext.permissions.includes('ALL') ||
        userContext.permissions.includes('analytics.read') ||
        userContext.permissions.includes('work_orders.read_all'));

    const isPrivileged = hasElevatedRole || hasAllOrAnalyticsPerm;

    if (userContext && !isPrivileged) {
      const assignedTargetId = userContext.userOrgId || userContext.userId;
      where.assignedToId = assignedTargetId;
    }
    if (filters) {
      const locs = this.toArr(filters.locations);
      if (locs) where.locationId = { in: locs };

      const cats = this.toArr(filters.categories);
      if (cats) {
        AND.push({
          OR: [
            { categoryId: { in: cats } },
            { category: { in: cats } },
          ],
        });
      }

      const assets = this.toArr(filters.assets);
      if (assets) where.assetId = { in: assets };

      if (
        filters.worker &&
        !['any value', 'is any value', 'ALL', 'all'].includes(filters.worker)
      ) {
        // Prevent IDOR: don't let regular users override their own RBAC
        if (isPrivileged || !where.assignedToId) {
          where.assignedToId = filters.worker;
        } else if (where.assignedToId !== filters.worker) {
          // If they try to fetch another worker, just force an impossible match or ignore
          AND.push({ assignedToId: filters.worker }); 
        }
      }
        
      if (
        filters.priority &&
        !['any value', 'is any value', 'ALL', 'all'].includes(filters.priority)
      ) {
        where.priority = filters.priority;
      }
        
      if (
        filters.type &&
        !['any value', 'is any value', 'ALL', 'all'].includes(filters.type)
      ) {
        AND.push({ maintenanceType: filters.type });
      }

      const assetCats = this.toArr(filters.assetCategory);
      if (assetCats) {
        AND.push({
          OR: [
            { asset: { categoryId: { in: assetCats } } },
            { asset: { category: { in: assetCats } } },
          ],
        });
      }

      // Team Filter — WO model uses assignedTeamId
      const teams = this.toArr(filters.teams);
      if (teams) {
        where.assignedTeamId = { in: teams };
      }

      // Primary Temporal Window Filter
      const dateCondition = this.getDateRangeCondition(
        filters.dateRange,
        timezone,
      );

      // Advanced Date Filters (Parsed from JSON strings)
      let parsedCompletedCondition: any = null;
      if (filters.dateCompletedFilters) {
        try {
          const parsed =
            typeof filters.dateCompletedFilters === 'string'
              ? JSON.parse(filters.dateCompletedFilters)
              : filters.dateCompletedFilters;
          const condition = this.parseDateFilters(parsed, timezone);
          if (condition && Object.keys(condition).length > 0) {
            parsedCompletedCondition = condition;
          }
        } catch (e) {}
      }

      let parsedDueCondition: any = null;
      if (filters.dueDateFilters) {
        try {
          const parsed =
            typeof filters.dueDateFilters === 'string'
              ? JSON.parse(filters.dueDateFilters)
              : filters.dueDateFilters;
          const condition = this.parseDateFilters(parsed, timezone);
          if (condition && Object.keys(condition).length > 0) {
            parsedDueCondition = condition;
          }
        } catch (e) {}
      }

      // If user provided a specific completedAt filter, apply it without dropping active backlog
      if (parsedCompletedCondition) {
        if (filters.status === 'COMPLETED') {
          where.completedAt = parsedCompletedCondition;
        } else {
          AND.push({
            OR: [
              { completedAt: parsedCompletedCondition },
              { completedAt: null },
            ],
          });
        }
      }

      if (parsedDueCondition) {
        AND.push({
          OR: [
            { dueDate: parsedDueCondition },
            { dueDate: null },
          ],
        });
      }

      // Apply primary dateCondition if dateRange is provided
      if (dateCondition) {
        AND.push({
          OR: [
            { createdAt: dateCondition },
            { completedAt: dateCondition },
            { status: { in: ['OPEN', 'ON_HOLD', 'IN_PROGRESS', 'PENDING_APPROVAL'] } },
          ],
        });
      }

      // Downtime Category Mapping
      if (filters.downtimeCategory === 'Planned') {
        AND.push({
          maintenanceType: { in: ['PREVENTIVE', 'INSPECTION', 'SAFETY'] },
        });
      } else if (filters.downtimeCategory === 'Unplanned') {
        AND.push({
          maintenanceType: { in: ['REACTIVE', 'CORRECTIVE', 'EMERGENCY'] },
        });
      }
      
      if (AND.length > 0) {
        where.AND = AND;
      }
    }
    return where;
  }

  private buildMeterWhere(organizationId: string, filters?: any) {
    const timezone = filters?.timezone || 'UTC';
    const meterCondition: any = { organizationId };
    if (filters) {
      const locs = this.toArr(filters.locations);
      if (locs) meterCondition.locationId = { in: locs };

      const meterNames = this.toArr(filters.meterName);
      if (meterNames) meterCondition.id = { in: meterNames };

      const assets = this.toArr(filters.assets);
      if (assets) meterCondition.assetId = { in: assets };

      const assetCats = this.toArr(filters.assetCategory);
      if (assetCats) meterCondition.asset = { categoryId: { in: assetCats } };

      const meterCats = this.toArr(filters.meterCategory);
      if (meterCats) meterCondition.categoryId = { in: meterCats };
    }
    const where: any = { meter: meterCondition };
    if (filters?.dateRange) {
      const dateCondition = this.getDateRangeCondition(
        filters.dateRange,
        timezone,
      );
      if (dateCondition) where.createdAt = dateCondition;
    }
    return where;
  }

  private getDateRangeCondition(
    range?: string,
    timezone: string = 'UTC',
  ): { gte?: Date; lte?: Date } | undefined {
    if (!range || range === 'All Time' || range === 'is any value')
      return undefined;

    const nowUTC = new Date();
    const zonedNow = toZonedTime(nowUTC, timezone);
    const start = new Date(zonedNow);
    let end: Date | undefined;

    switch (range) {
      // ── Single-day ──────────────────────────────────────────────────────────
      case 'Today':
        start.setHours(0, 0, 0, 0);
        end = new Date(zonedNow);
        end.setHours(23, 59, 59, 999);
        break;
      case 'Yesterday': {
        const y = new Date(zonedNow);
        y.setDate(zonedNow.getDate() - 1);
        y.setHours(0, 0, 0, 0);
        start.setTime(y.getTime());
        end = new Date(y);
        end.setHours(23, 59, 59, 999);
        break;
      }
      // ── Rolling N days ──────────────────────────────────────────────────────
      case 'Last 7 Days':
        start.setDate(zonedNow.getDate() - 7);
        break;
      case 'Last 14 Days':
        start.setDate(zonedNow.getDate() - 14);
        break;
      case 'Last 28 Days':
        start.setDate(zonedNow.getDate() - 28);
        break;
      case 'Last 30 Days':
        start.setDate(zonedNow.getDate() - 30);
        break;
      case 'Last 90 Days':
        start.setDate(zonedNow.getDate() - 90);
        break;
      case 'Last 180 Days':
        start.setDate(zonedNow.getDate() - 180);
        break;
      case 'Last 365 Days':
        start.setDate(zonedNow.getDate() - 365);
        break;
      // ── Calendar-aligned (current period) ───────────────────────────────────
      case 'Year To Date':
        start.setMonth(0, 1);
        start.setHours(0, 0, 0, 0);
        break;
      case 'This Week': {
        const day = zonedNow.getDay(); // 0=Sun
        start.setDate(zonedNow.getDate() - day);
        start.setHours(0, 0, 0, 0);
        break;
      }
      case 'This Month':
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        break;
      case 'This Quarter': {
        const q = Math.floor(zonedNow.getMonth() / 3);
        start.setMonth(q * 3, 1);
        start.setHours(0, 0, 0, 0);
        break;
      }
      case 'This Year':
        start.setMonth(0, 1);
        start.setHours(0, 0, 0, 0);
        break;
      // ── Calendar-aligned (previous period) ──────────────────────────────────
      case 'Previous Week': {
        const day = zonedNow.getDay();
        end = new Date(zonedNow);
        end.setDate(zonedNow.getDate() - day - 1);
        end.setHours(23, 59, 59, 999);
        start.setTime(end.getTime());
        start.setDate(end.getDate() - 6);
        start.setHours(0, 0, 0, 0);
        break;
      }
      case 'Previous Month': {
        start.setDate(1);
        start.setMonth(zonedNow.getMonth() - 1);
        start.setHours(0, 0, 0, 0);
        end = new Date(
          zonedNow.getFullYear(),
          zonedNow.getMonth(),
          0,
          23,
          59,
          59,
          999,
        );
        break;
      }
      case 'Previous Quarter': {
        const q = Math.floor(zonedNow.getMonth() / 3);
        const pq = q === 0 ? 3 : q - 1;
        const yr =
          q === 0 ? zonedNow.getFullYear() - 1 : zonedNow.getFullYear();
        start.setFullYear(yr, pq * 3, 1);
        start.setHours(0, 0, 0, 0);
        end = new Date(yr, pq * 3 + 3, 0, 23, 59, 59, 999);
        break;
      }
      case 'Previous Year': {
        const py = zonedNow.getFullYear() - 1;
        start.setFullYear(py, 0, 1);
        start.setHours(0, 0, 0, 0);
        end = new Date(py, 11, 31, 23, 59, 59, 999);
        break;
      }
      default:
        return undefined;
    }

    const startUTC = fromZonedTime(start, timezone);
    const endUTC = end ? fromZonedTime(end, timezone) : undefined;

    return endUTC ? { gte: startUTC, lte: endUTC } : { gte: startUTC };
  }

  private buildPartWhere(organizationId: string, filters?: any) {
    const where: any = { organizationId, deletedAt: null };
    if (filters) {
      const partLocs = this.toArr(filters.partLocation);
      if (partLocs) where.locationId = { in: partLocs };

      const partCats = this.toArr(filters.partCategory);
      if (partCats) where.categoryId = { in: partCats };

      if (
        filters.partNumber &&
        !['any value', 'is any value', 'ALL', 'all', ''].includes(
          filters.partNumber,
        )
      ) {
        where.partNumber = {
          contains: filters.partNumber,
          mode: 'insensitive',
        };
      }
    }
    return where;
  }

  private buildRequestWhere(organizationId: string, filters?: any) {
    const timezone = filters?.timezone || 'UTC';
    const where: any = { organizationId, deletedAt: null };
    if (filters) {
      const locs = this.toArr(filters.locations);
      if (locs) where.locationId = { in: locs };

      const assets = this.toArr(filters.assets);
      if (assets) where.assetId = { in: assets };

      const cats = this.toArr(filters.categories);
      if (cats) {
        where.OR = [
          { workOrder: { OR: [{ categoryId: { in: cats } }, { category: { in: cats } }] } },
          { asset: { OR: [{ categoryId: { in: cats } }, { category: { in: cats } }] } },
        ];
      }

      if (
        filters.priority &&
        !['any value', 'is any value', 'ALL', 'all'].includes(filters.priority)
      ) {
        where.priority = filters.priority;
      }

      const dateCondition = this.getDateRangeCondition(
        filters.dateRange,
        timezone,
      );
      if (dateCondition) {
        where.createdAt = dateCondition;
      }
    }
    return where;
  }

  private parseDateFilters(dateFilters: any[], timezone: string = 'UTC') {
    if (!dateFilters || !Array.isArray(dateFilters) || dateFilters.length === 0)
      return {};

    const conditions: any[] = [];
    dateFilters.forEach((f) => {
      const nowUTC = new Date();
      const zonedNow = toZonedTime(nowUTC, timezone);
      const date = new Date(zonedNow);
      const amount = parseInt(f.value);

      switch (f.operator) {
        case 'is in the last':
          if (f.unit.includes('second'))
            date.setSeconds(zonedNow.getSeconds() - amount);
          else if (f.unit.includes('minute'))
            date.setMinutes(zonedNow.getMinutes() - amount);
          else if (f.unit.includes('hour'))
            date.setHours(zonedNow.getHours() - amount);
          else if (f.unit.includes('day'))
            date.setDate(zonedNow.getDate() - amount);
          else if (f.unit.includes('week'))
            date.setDate(zonedNow.getDate() - amount * 7);
          else if (f.unit.includes('month'))
            date.setMonth(zonedNow.getMonth() - amount);
          else if (f.unit.includes('quarter'))
            date.setMonth(zonedNow.getMonth() - amount * 3);
          else if (f.unit.includes('year'))
            date.setFullYear(zonedNow.getFullYear() - amount);

          if (f.unit.startsWith('complete')) {
            if (f.unit.includes('minute')) date.setSeconds(0, 0);
            else if (f.unit.includes('hour')) date.setMinutes(0, 0, 0);
            else if (f.unit.includes('day')) date.setHours(0, 0, 0, 0);
            else if (f.unit.includes('week')) {
              date.setDate(date.getDate() - date.getDay());
              date.setHours(0, 0, 0, 0);
            } else if (f.unit.includes('month')) date.setDate(1);
            else if (f.unit.includes('quarter')) {
              const q = Math.floor(date.getMonth() / 3);
              date.setMonth(q * 3, 1);
            } else if (f.unit.includes('year')) date.setMonth(0, 1);
          }
          conditions.push({ gte: fromZonedTime(date, timezone) });
          break;
        case 'is before':
          conditions.push({ lt: fromZonedTime(new Date(f.value), timezone) });
          break;
        case 'is on or after':
          conditions.push({ gte: fromZonedTime(new Date(f.value), timezone) });
          break;
        case 'is null':
          conditions.push({ equals: null });
          break;
        case 'is not null':
          conditions.push({ not: null });
          break;
        case 'is on the day':
          const startOfDay = new Date(f.value);
          startOfDay.setHours(0, 0, 0, 0);
          const endOfDay = new Date(f.value);
          endOfDay.setHours(23, 59, 59, 999);
          conditions.push({
            gte: fromZonedTime(startOfDay, timezone),
            lte: fromZonedTime(endOfDay, timezone),
          });
          break;
        case 'is this':
          if (f.unit.includes('day')) {
            const s = new Date(zonedNow);
            s.setHours(0, 0, 0, 0);
            const e = new Date(zonedNow);
            e.setHours(23, 59, 59, 999);
            conditions.push({
              gte: fromZonedTime(s, timezone),
              lte: fromZonedTime(e, timezone),
            });
          } else if (f.unit.includes('week')) {
            const startOfWeek = new Date(zonedNow);
            startOfWeek.setDate(zonedNow.getDate() - zonedNow.getDay());
            startOfWeek.setHours(0, 0, 0, 0);
            conditions.push({ gte: fromZonedTime(startOfWeek, timezone) });
          } else if (f.unit.includes('month')) {
            const startOfMonth = new Date(
              zonedNow.getFullYear(),
              zonedNow.getMonth(),
              1,
            );
            conditions.push({ gte: fromZonedTime(startOfMonth, timezone) });
          }
          break;
        case 'is next':
          const nextDate = new Date(zonedNow);
          if (f.unit.includes('day'))
            nextDate.setDate(zonedNow.getDate() + amount);
          else if (f.unit.includes('week'))
            nextDate.setDate(zonedNow.getDate() + amount * 7);
          else if (f.unit.includes('month'))
            nextDate.setMonth(zonedNow.getMonth() + amount);
          conditions.push({
            lte: fromZonedTime(nextDate, timezone),
            gte: fromZonedTime(zonedNow, timezone),
          });
          break;
        case 'is previous':
          const prevDate = new Date(zonedNow);
          if (f.unit.includes('day'))
            prevDate.setDate(zonedNow.getDate() - amount);
          else if (f.unit.includes('week'))
            prevDate.setDate(zonedNow.getDate() - amount * 7);
          else if (f.unit.includes('month'))
            prevDate.setMonth(zonedNow.getMonth() - amount);
          conditions.push({
            gte: fromZonedTime(prevDate, timezone),
            lte: fromZonedTime(zonedNow, timezone),
          });
          break;
        case 'is in the year':
          const yearStart = new Date(parseInt(f.value), 0, 1);
          const yearEnd = new Date(parseInt(f.value), 11, 31, 23, 59, 59);
          conditions.push({
            gte: fromZonedTime(yearStart, timezone),
            lte: fromZonedTime(yearEnd, timezone),
          });
          break;
        case 'is in the month':
          const [y, m] = f.value.split('-').map(Number);
          const monthStart = new Date(y, m - 1, 1);
          const monthEnd = new Date(y, m, 0, 23, 59, 59);
          conditions.push({
            gte: fromZonedTime(monthStart, timezone),
            lte: fromZonedTime(monthEnd, timezone),
          });
          break;
      }
    });

    if (conditions.length === 0) return {};
    return conditions.length === 1 ? conditions[0] : { AND: conditions };
  }

  async buildReport(
    organizationId: string,
    dataSource: string,
    dimension: string,
    metric: string,
    userContext?: any,
    dateRange?: string,
  ) {
    const elevatedRoles = [
      'OWNER',
      'ADMIN',
      'ADMINISTRATOR',
      'LIMITED_ADMIN',
      'SUPER_ADMIN',
      'SYSTEM_ADMIN',
      'SYSTEM_ADMIN_ROLE',
      'MANAGER',
      'MAINTENANCE_MANAGER',
      'MAINTENANCE MANAGER',
    ];
    const userRole = userContext?.role ? String(userContext.role).toUpperCase() : '';
    const isPrivileged =
      elevatedRoles.includes(userRole) ||
      userContext?.systemRole === 'SUPER_ADMIN' ||
      (userContext?.permissions &&
        (userContext.permissions.includes('ALL') ||
          userContext.permissions.includes('analytics.read') ||
          userContext.permissions.includes('work_orders.read_all')));

    const rbacWhere: any = {};
    if (userContext && !isPrivileged) {
      rbacWhere.assignedToId = userContext.userOrgId || userContext.userId;
    }

    const dateCondition = this.getDateRangeCondition(dateRange);

    if (dataSource === 'WORK_ORDERS') {
      let groupByField = dimension;
      if (dimension === 'woLocation') groupByField = 'locationId';
      else if (dimension === 'woAsset') groupByField = 'assetId';
      else if (dimension === 'woCategory') groupByField = 'categoryId';
      else if (dimension === 'type') groupByField = 'maintenanceType';
      else if (dimension === 'workerName') groupByField = 'assignedToId';

      const validDimensions = [
        'locationId',
        'assetId',
        'categoryId',
        'maintenanceType',
        'assignedToId',
        'status',
        'priority',
      ];
      if (!validDimensions.includes(groupByField))
        groupByField = 'maintenanceType';

      const query: any = {
        by: [groupByField as any],
        where: {
          organizationId,
          deletedAt: null,
          ...rbacWhere,
          ...(dateCondition ? { createdAt: dateCondition } : {}),
        },
      };

      if (metric === 'workOrderCount') {
        query._count = { id: true };
      } else if (metric === 'totalHours') {
        query._sum = { actualHours: true, estimatedHours: true };
      } else if (metric === 'totalLaborCost') {
        query._sum = { laborCost: true };
      }

      const groups = await this.prisma.workOrder.groupBy(query);

      const ids = groups.map((g: any) => g[groupByField]).filter(Boolean);
      const nameMap = new Map<string, string>();

      if (groupByField === 'locationId' && ids.length > 0) {
        const locs = await this.prisma.location.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
        locs.forEach((l: any) => nameMap.set(l.id, l.name));
      } else if (groupByField === 'assetId' && ids.length > 0) {
        const assets = await this.prisma.asset.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
        assets.forEach((a: any) => nameMap.set(a.id, a.name));
      } else if (groupByField === 'categoryId' && ids.length > 0) {
        const cats = await this.prisma.category.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
        cats.forEach((c: any) => nameMap.set(c.id, c.name));
      } else if (groupByField === 'assignedToId' && ids.length > 0) {
        const uos = await this.prisma.userOrganization.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            user: { select: { name: true, firstName: true, lastName: true } },
          },
        });
        uos.forEach((uo: any) =>
          nameMap.set(
            uo.id,
            uo.user?.name ||
              [uo.user?.firstName, uo.user?.lastName]
                .filter(Boolean)
                .join(' ') ||
              'Assigned User',
          ),
        );
      }

      const results = groups.map((g: any) => {
        const rawId = g[groupByField];
        const label = rawId ? nameMap.get(rawId) || rawId : 'Unassigned / General';
        let value = 0;
        if (metric === 'workOrderCount') value = g._count?.id || 0;
        else if (metric === 'totalHours')
          value = Number(g._sum?.actualHours || g._sum?.estimatedHours || 0);
        else if (metric === 'totalLaborCost')
          value = Number(g._sum?.laborCost || 0);

        return { name: label, value: Math.round(value * 100) / 100 };
      });

      return results.sort((a, b) => b.value - a.value);
    } else {
      const logs = await this.prisma.workOrderTimeLog.findMany({
        take: 10000,
        where: {
          organizationId,
          workOrder: { deletedAt: null },
          ...(dateCondition ? { createdAt: dateCondition } : {}),
          ...(userContext && !isPrivileged
            ? { userId: userContext.userOrgId || userContext.userId }
            : {}),
        },
        include: {
          workOrder: {
            select: {
              id: true,
              maintenanceType: true,
              category: true,
              location: { select: { id: true, name: true } },
              asset: { select: { id: true, name: true } },
              categoryRef: { select: { id: true, name: true } },
            },
          },
          user: {
            select: {
              id: true,
              user: {
                select: { id: true, name: true, firstName: true, lastName: true },
              },
            },
          },
        },
      });

      const groups: Record<
        string,
        { label: string; sum: number; uniqueWOs: Set<string> }
      > = {};

      logs.forEach((log: any) => {
        let dimValue = 'Unassigned / General';
        if (dimension === 'woLocation')
          dimValue = log.workOrder?.location?.name || 'Unassigned / General';
        else if (dimension === 'woAsset')
          dimValue = log.workOrder?.asset?.name || 'Unassigned / General';
        else if (dimension === 'woCategory')
          dimValue =
            log.workOrder?.categoryRef?.name ||
            (log.workOrder?.category && log.workOrder.category.trim()
              ? log.workOrder.category.trim()
              : 'Unassigned / General');
        else if (dimension === 'workerName')
          dimValue =
            log.user?.user?.name ||
            [log.user?.user?.firstName, log.user?.user?.lastName]
              .filter(Boolean)
              .join(' ') ||
            'Unassigned';
        else if (dimension === 'type')
          dimValue = log.workOrder?.maintenanceType || 'General';

        if (!groups[dimValue])
          groups[dimValue] = { label: dimValue, sum: 0, uniqueWOs: new Set() };
        groups[dimValue].uniqueWOs.add(log.workOrderId);

        if (metric === 'totalHours')
          groups[dimValue].sum += Number(log.hoursLogged) || 0;
        else if (metric === 'totalLaborCost')
          groups[dimValue].sum += Number(log.totalCost) || 0;
      });

      return Object.values(groups)
        .map((g) => ({
          name: g.label,
          value:
            metric === 'workOrderCount'
              ? g.uniqueWOs.size
              : Math.round(g.sum * 100) / 100,
        }))
        .sort((a, b) => b.value - a.value);
    }
  }
}
