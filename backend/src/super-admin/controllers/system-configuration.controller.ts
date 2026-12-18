import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import { SystemConfigurationService } from '../services/system-configuration.service';
import { UpdateSystemConfigDto } from '../dto/system-config.dto';

@Controller('system/settings')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class SystemConfigurationController {
  constructor(private readonly configService: SystemConfigurationService) {}

  @Get()
  async getSettings() {
    return this.configService.getConfiguration();
  }

  @Patch()
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async updateSettings(@Body() dto: UpdateSystemConfigDto) {
    return this.configService.updateConfiguration(dto);
  }
}
