import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Query,
  UseGuards,
  Patch,
  Body,
  Delete,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { OrganizationsAdminService } from '../services/organizations-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  CreateOrganizationDto,
  UpdateOrganizationStatusDto,
  SuspendOrganizationDto,
  UpdateOrganizationPlanDto,
  UpdateModulesDto,
  HardDeleteOrganizationDto,
} from '../dto/organizations.dto';

@Controller('system/organizations')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@UseInterceptors(SystemAuditInterceptor)
@AllowAnyRole()
export class OrganizationsAdminController {
  constructor(private readonly orgAdminService: OrganizationsAdminService) {}

  @Get()
  async getOrganizations(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.orgAdminService.findAll(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
      search,
      status,
    );
  }

  @Post()
  async createOrganization(@Body() dto: CreateOrganizationDto) {
    return this.orgAdminService.createOrganization(dto.name);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.orgAdminService.findOne(id);
  }

  @Patch(':id/status')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrganizationStatusDto,
  ) {
    return this.orgAdminService.updateStatus(id, dto.status, dto.reason);
  }

  @Patch(':id/plan')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async updatePlan(
    @Param('id') id: string,
    @Body() dto: UpdateOrganizationPlanDto,
  ) {
    return this.orgAdminService.updatePlan(id, dto);
  }

  @Patch(':id/approve')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async approveSignup(@Param('id') id: string) {
    return this.orgAdminService.updateStatus(id, 'ACTIVE');
  }

  @Patch(':id/suspend')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async suspend(@Param('id') id: string, @Body() dto: SuspendOrganizationDto) {
    return this.orgAdminService.updateStatus(id, 'SUSPENDED', dto.reason);
  }

  @Patch(':id/reactivate')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async reactivate(@Param('id') id: string) {
    return this.orgAdminService.updateStatus(id, 'ACTIVE');
  }

  @Patch(':id/archive')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async archive(@Param('id') id: string) {
    return this.orgAdminService.updateStatus(id, 'ARCHIVED');
  }

  @Patch(':id/request-deletion')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async requestPermanentDeletion(@Param('id') id: string) {
    return this.orgAdminService.updateStatus(id, 'PENDING_DELETION');
  }

  @Get(':id/export')
  async exportData(@Param('id') id: string) {
    return this.orgAdminService.exportOrganizationData(id);
  }

  @Patch(':id/modules')
  async updateModules(
    @Param('id') id: string,
    @Body() dto: UpdateModulesDto,
  ) {
    return this.orgAdminService.updateModules(id, dto.modules);
  }

  @Patch(':id')
  @Put(':id')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async updateOrganization(@Param('id') id: string, @Body() data: any) {
    return this.orgAdminService.updateOrganization(id, data);
  }

  @Delete(':id/hard-delete')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async hardDelete(
    @Param('id') id: string,
    @Body() dto: HardDeleteOrganizationDto,
  ) {
    return this.orgAdminService.hardDeleteOrganization(
      id,
      dto.confirmationName,
    );
  }
}
