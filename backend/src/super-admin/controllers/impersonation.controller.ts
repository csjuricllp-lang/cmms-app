import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  Param,
  Patch,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { ImpersonationService } from '../services/impersonation.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@Controller('system/impersonation')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class ImpersonationController {
  constructor(private readonly impersonationService: ImpersonationService) {}

  @Post('start')
  async startImpersonation(
    @Request() req: any,
    @Body('organizationId') organizationId: string,
    @Body('reason') reason?: string,
    @Body('userId') userId?: string,
  ) {
    if (!organizationId) {
      throw new BadRequestException('organizationId is required.');
    }
    return this.impersonationService.startImpersonation(
      req.user.id,
      organizationId,
      reason?.trim(),
      req.ip,
      false,
      userId || undefined,
    );
  }

  @Patch(':sessionId/end')
  async endImpersonation(
    @Param('sessionId') sessionId: string,
    @Request() req: any,
  ) {
    return this.impersonationService.endImpersonation(sessionId, req.user);
  }
}
