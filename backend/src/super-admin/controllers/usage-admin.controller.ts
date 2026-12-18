import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { UsageAdminService } from '../services/usage-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { GrantUsageExceptionDto } from '../dto/usage-admin.dto';

@Controller('system/usage')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class UsageAdminController {
  constructor(private readonly usageAdminService: UsageAdminService) {}

  @Get(':orgId')
  async getUsage(@Param('orgId') orgId: string) {
    return this.usageAdminService.getUsage(orgId);
  }

  @Post(':orgId/exception')
  async grantException(
    @Param('orgId') orgId: string,
    @Body() dto: GrantUsageExceptionDto,
  ) {
    const { reason, ...limits } = dto;
    return this.usageAdminService.grantException(orgId, limits, reason);
  }
}
