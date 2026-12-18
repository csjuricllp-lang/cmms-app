import {
  Controller,
  Get,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { PlatformAnalyticsService } from '../services/platform-analytics.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';

@Controller('system/metrics')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class PlatformAnalyticsController {
  constructor(
    private readonly platformAnalyticsService: PlatformAnalyticsService,
  ) {}

  @Get()
  async getMetrics() {
    return this.platformAnalyticsService.getMetricsSnapshot();
  }

  @Get('integrations')
  async getIntegrationsHealth() {
    return this.platformAnalyticsService.getIntegrationsHealth();
  }

  @Get('audit-logs')
  async getAuditLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('actor') actor?: string,
    @Query('organization') organization?: string,
    @Query('action') action?: string,
    @Query('date') date?: string,
  ) {
    return this.platformAnalyticsService.getAuditLogs({
      page: page ? Math.max(1, parseInt(page, 10)) : 1,
      limit: limit ? Math.min(parseInt(limit, 10), 1000) : 20,
      search,
      actor,
      organization,
      action,
      date,
    });
  }
}
