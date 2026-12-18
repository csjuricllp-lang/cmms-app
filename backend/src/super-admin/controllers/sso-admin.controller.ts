import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { SsoAdminService } from '../services/sso-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import { ConfigureSsoDto } from '../dto/sso.dto';

@Controller('system/organizations/:id/sso')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class SsoAdminController {
  constructor(private readonly ssoAdminService: SsoAdminService) {}

  @Get()
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async getSsoConfig(@Param('id') organizationId: string) {
    return this.ssoAdminService.getSsoConfig(organizationId);
  }

  @Post()
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async upsertSsoConfig(
    @Param('id') organizationId: string,
    @Body() dto: ConfigureSsoDto,
  ) {
    return this.ssoAdminService.upsertSsoConfig(organizationId, dto);
  }

  @Delete()
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async deleteSsoConfig(@Param('id') organizationId: string) {
    return this.ssoAdminService.deleteSsoConfig(organizationId);
  }
}
