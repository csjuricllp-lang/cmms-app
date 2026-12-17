import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Delete,
  UseGuards,
  Req,
} from '@nestjs/common';
import { InvitationsService } from './invitations.service';
import { InviteUserDto } from './dto/invite-user.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { Public } from '../auth/decorators/public.decorator';

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.MANAGE_USERS)
  findAll(@Req() req: any) {
    return this.invitationsService.findAll(req.user.organizationId);
  }

  @Post('invite')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.MANAGE_USERS)
  invite(@Body() inviteDto: InviteUserDto, @Req() req: any) {
    return this.invitationsService.invite(
      inviteDto,
      req.user.userId,
      req.user.organizationId,
    );
  }

  @Post(':id/resend')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.MANAGE_USERS)
  resend(@Param('id') id: string, @Req() req: any) {
    return this.invitationsService.resend(id, req.user.organizationId);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.MANAGE_USERS)
  revoke(@Param('id') id: string, @Req() req: any) {
    return this.invitationsService.revoke(id, req.user.organizationId);
  }

  @Public()
  @Post('accept')
  accept(@Body() acceptDto: AcceptInvitationDto) {
    return this.invitationsService.accept(acceptDto);
  }

  @Public()
  @Get('validate/:token')
  validate(@Param('token') token: string) {
    return this.invitationsService.getInvitation(token);
  }
}
