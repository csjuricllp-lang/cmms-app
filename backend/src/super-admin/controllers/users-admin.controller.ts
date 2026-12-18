import {
  Controller,
  Get,
  Query,
  UseGuards,
  Patch,
  Param,
  Body,
  Request,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { UsersAdminService } from '../services/users-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  SuspendUserDto,
  ToggleTesterDto,
  SignOutSessionDto,
  AssignOrganizationDto,
} from '../dto/users-admin.dto';

@Controller('system/users')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class UsersAdminController {
  constructor(private readonly usersAdminService: UsersAdminService) {}

  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('organizationId') organizationId?: string,
    @Query('accountType') accountType?: string,
    @Query('hideTestUsers') hideTestUsers?: string,
    @Query('status') status?: string,
  ) {
    return this.usersAdminService.findAll(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
      search,
      organizationId,
      accountType,
      hideTestUsers === 'true' || hideTestUsers === '1',
      status,
    );
  }

  @Post(':id/assign-organization')
  async assignToOrganization(
    @Param('id') id: string,
    @Body() dto: AssignOrganizationDto,
  ) {
    return this.usersAdminService.assignToOrganization(
      id,
      dto.organizationId,
      dto.roleName,
    );
  }

  @Patch(':id/tester')
  async toggleTesterStatus(
    @Param('id') id: string,
    @Body() dto: ToggleTesterDto,
  ) {
    return this.usersAdminService.toggleTesterStatus(id, dto.isTester);
  }

  @Patch(':id/suspend')
  async suspendUser(
    @Param('id') id: string,
    @Body() dto: SuspendUserDto,
    @Request() req: any,
  ) {
    return this.usersAdminService.suspendUser(id, dto.reason, req.user);
  }

  @Patch(':id/activate')
  async activateUser(@Param('id') id: string) {
    return this.usersAdminService.activateUser(id);
  }

  @Post(':id/sign-out')
  async signOutAllSessions(@Param('id') id: string, @Request() req: any) {
    return this.usersAdminService.signOutAllSessions(id, req.user);
  }

  @Post(':id/sign-out-session')
  async signOutSession(
    @Param('id') id: string,
    @Body() dto: SignOutSessionDto,
  ) {
    return this.usersAdminService.signOutSession(id, dto.sessionId);
  }
}
