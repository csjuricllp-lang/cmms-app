import {
  Controller,
  Post,
  Body,
  UseGuards,
  Param,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { InternalToolsService } from '../services/internal-tools.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import { SeedDataDto, ClearCacheDto } from '../dto/internal-tools.dto';

@Controller('system/internal')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class InternalToolsController {
  constructor(private readonly internalToolsService: InternalToolsService) {}

  @Post('seed')
  @RequireSystemRole(SystemRole.SUPER_ADMIN, SystemRole.TESTER)
  async seedData(@Body() dto: SeedDataDto) {
    return this.internalToolsService.seedData(
      dto.organizationId,
      dto.count,
      dto.type,
    );
  }

  @Post('cache/clear')
  @RequireSystemRole(SystemRole.SUPER_ADMIN, SystemRole.TESTER)
  async clearCache(@Body() dto: ClearCacheDto) {
    return this.internalToolsService.clearCache(dto.target);
  }

  @Post('crons/trigger/:jobName')
  @RequireSystemRole(SystemRole.SUPER_ADMIN, SystemRole.TESTER)
  async triggerCron(@Param('jobName') jobName: string) {
    return this.internalToolsService.triggerCron(jobName);
  }
}
