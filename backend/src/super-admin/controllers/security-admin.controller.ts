import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { SecurityAdminService } from '../services/security-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';

@Controller('system/security')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class SecurityAdminController {
  constructor(private readonly securityAdminService: SecurityAdminService) {}

  @Get('metrics')
  async getMetrics() {
    return this.securityAdminService.getMetrics();
  }

  @Get('locked-accounts')
  async getLockedAccounts() {
    return this.securityAdminService.getLockedAccounts();
  }

  @Post('unlock-account/:id')
  async unlockAccount(@Param('id') id: string) {
    return this.securityAdminService.unlockAccount(id);
  }

  @Post('revoke-session/:id')
  async revokeSession(@Param('id') id: string) {
    return this.securityAdminService.revokeSession(id);
  }

  @Get('impersonations')
  async getImpersonations() {
    return this.securityAdminService.getImpersonations();
  }
}
