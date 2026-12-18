import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { QueuesAdminService } from '../services/queues-admin.service';
import { CronHealthService } from '../services/cron-health.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';

@Controller('system/queues')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class QueuesAdminController {
  constructor(
    private readonly queuesAdminService: QueuesAdminService,
    private readonly cronHealthService: CronHealthService,
  ) {}

  @Get()
  async getQueuesStatus() {
    return this.queuesAdminService.getQueuesStatus();
  }

  @Get('crons')
  async getCronsStatus() {
    return this.cronHealthService.getAll();
  }

  @Get(':queueName/jobs/failed')
  async getFailedJobs(
    @Param('queueName') queueName: string,
    @Query('limit') limit?: string,
  ) {
    return this.queuesAdminService.getFailedJobs(
      queueName,
      Math.min(parseInt(limit || '50', 10) || 50, 200),
    );
  }

  @Post(':queueName/jobs/:jobId/retry')
  async retryJob(
    @Param('queueName') queueName: string,
    @Param('jobId') jobId: string,
  ) {
    return this.queuesAdminService.retryJob(queueName, jobId);
  }

  @Post(':queueName/jobs/retry-all')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async retryAllFailed(@Param('queueName') queueName: string) {
    return this.queuesAdminService.retryAllFailed(queueName);
  }

  @Delete(':queueName/jobs/failed')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async clearFailed(@Param('queueName') queueName: string) {
    return this.queuesAdminService.clearFailed(queueName);
  }
}
