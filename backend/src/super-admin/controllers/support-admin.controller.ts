import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  UseGuards,
  Request,
  Body,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { SupportAdminService } from '../services/support-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import { ImpersonateUserDto, ReplyToTicketDto } from '../dto/support-admin.dto';

@Controller('system/support')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class SupportAdminController {
  constructor(private readonly supportAdminService: SupportAdminService) {}

  @Get('users/search')
  async searchUsers(@Query('q') query: string) {
    return this.supportAdminService.searchUsers(query);
  }

  @Post('impersonate/:userId')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async impersonateUser(
    @Request() req: any,
    @Param('userId') targetUserId: string,
    @Body() dto: ImpersonateUserDto,
  ) {
    return this.supportAdminService.impersonateUser(
      req.user.id,
      targetUserId,
      dto.organizationId,
      dto.reason,
      req.ip,
    );
  }

  @Post('reset-password/:userId')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async resetPassword(
    @Request() req: any,
    @Param('userId') targetUserId: string,
  ) {
    return this.supportAdminService.resetPassword(
      req.user.id,
      targetUserId,
      req.ip,
    );
  }

  // ==========================================
  // Native Ticketing System
  // ==========================================

  @Get('tickets')
  async getTickets(@Query('status') status?: string) {
    return this.supportAdminService.getTickets(status);
  }

  @Get('tickets/:ticketId')
  async getTicketDetails(@Param('ticketId') ticketId: string) {
    return this.supportAdminService.getTicketDetails(ticketId);
  }

  @Post('tickets/:ticketId/reply')
  async replyToTicket(
    @Request() req: any,
    @Param('ticketId') ticketId: string,
    @Body() dto: ReplyToTicketDto,
  ) {
    return this.supportAdminService.replyToTicket(
      req.user.id,
      ticketId,
      dto.content,
    );
  }

  @Post('tickets/:ticketId/resolve')
  async resolveTicket(
    @Request() req: any,
    @Param('ticketId') ticketId: string,
  ) {
    return this.supportAdminService.resolveTicket(req.user.id, ticketId);
  }
}
