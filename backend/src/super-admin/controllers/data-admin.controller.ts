import {
  Controller,
  Get,
  Post,
  UseGuards,
  Request,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { DataAdminService } from '../services/data-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import { GarbageCollectDto } from '../dto/data-admin.dto';
import { Body } from '@nestjs/common';

@Controller('system/data')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class DataAdminController {
  constructor(private readonly dataAdminService: DataAdminService) {}

  @Get('metrics')
  async getTenantMetrics() {
    return this.dataAdminService.getTenantMetrics();
  }

  @Post('garbage-collect')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async runGarbageCollection(
    @Request() req: any,
    @Body() dto: GarbageCollectDto,
  ) {
    // req.user contains the decoded JWT from JwtStrategy
    return this.dataAdminService.runGarbageCollection(
      req.user.id,
      dto.dryRun,
      dto.targetOrgId,
    );
  }
}
