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
} from '@nestjs/common';
import { UsersAdminService } from '../services/users-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  SuspendUserDto,
  ToggleTesterDto,
  SignOutSessionDto,
} from '../dto/users-admin.dto';

@Controller('system/users')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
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
    @Body() dto: { organizationId: string; roleName?: string },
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
    const adminId = req.user.id;
    return this.usersAdminService.suspendUser(id, dto.reason, adminId);
  }

  @Patch(':id/activate')
  async activateUser(@Param('id') id: string) {
    return this.usersAdminService.activateUser(id);
  }

  @Post(':id/sign-out')
  async signOutAllSessions(@Param('id') id: string) {
    return this.usersAdminService.signOutAllSessions(id);
  }

  @Post(':id/sign-out-session')
  async signOutSession(
    @Param('id') id: string,
    @Body() dto: SignOutSessionDto,
  ) {
    return this.usersAdminService.signOutSession(id, dto.sessionId);
  }
}
