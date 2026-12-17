import { Controller, Get, UseGuards, Logger, Req, Query } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CheckPermissions } from '../auth/decorators/check-permissions.decorator';

@Controller('analytics')
export class AnalyticsController {
  private readonly logger = new Logger(AnalyticsController.name);
  constructor(private readonly analyticsService: AnalyticsService) {}

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @CheckPermissions('analytics.read')
  @Get('dashboard')
  async getDashboardStats(@Req() req: any, @Query() filters: any) {
    const organizationId = req.user.organizationId;
    this.logger.log(
      `GET /dashboard - User: ${req.user.userId}, Org: ${organizationId}`,
    );

    const stats = await this.analyticsService.getDashboardStats(
      organizationId,
      filters,
      {
        userId: req.user.userId,
        role: req.user.role,
        userOrgId: req.user.userOrgId,
        permissions: req.user.permissions,
        systemRole: req.user.systemRole,
      },
    );

    return {
      status: 'success',
      message: 'Access Granted: PBAC/JWT verified.',
      timestamp: new Date().toISOString(),
      user: {
        id: req.user.userId,
        orgId: organizationId,
        permissions: req.user.permissions,
      },
      data: stats,
    };
  }

  /** Just the numbers the Dashboard page shows; much faster than /dashboard. */
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @CheckPermissions('analytics.read')
  @Get('dashboard-summary')
  async getDashboardSummary(@Req() req: any, @Query() filters: any) {
    const organizationId = req.user.organizationId;
    const data = await this.analyticsService.getDashboardSummary(
      organizationId,
      filters,
      {
        userId: req.user.userId,
        role: req.user.role,
        userOrgId: req.user.userOrgId,
        permissions: req.user.permissions,
        systemRole: req.user.systemRole,
      },
    );
    return { status: 'success', timestamp: new Date().toISOString(), data };
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @CheckPermissions('analytics.read')
  @Get('build-report')
  async buildReport(@Req() req: any, @Query() query: any) {
    const organizationId = req.user.organizationId;
    const { dataSource, dimension, metric, dateRange } = query;

    if (!dataSource || !dimension || !metric) {
      return { status: 'error', message: 'Missing required parameters: dataSource, dimension, metric' };
    }

    this.logger.log(
      `GET /build-report - User: ${req.user.userId}, Org: ${organizationId}, DataSource: ${dataSource}, Dimension: ${dimension}, Metric: ${metric}, DateRange: ${dateRange || 'All Time'}`,
    );

    const data = await this.analyticsService.buildReport(
      organizationId,
      dataSource,
      dimension,
      metric,
      {
        userId: req.user.userId,
        role: req.user.role,
        userOrgId: req.user.userOrgId,
        permissions: req.user.permissions,
      },
      dateRange,
    );

    return {
      status: 'success',
      data,
    };
  }
}
