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
} from '@nestjs/common';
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
  UpdateOrganizationTierDto,
  HardDeleteOrganizationDto,
} from '../dto/organizations.dto';

@Controller('system/organizations')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
export class OrganizationsAdminController {
  constructor(private readonly orgAdminService: OrganizationsAdminService) {}

  @Get()
  async getOrganizations(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.orgAdminService.findAll(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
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
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrganizationStatusDto,
  ) {
    return this.orgAdminService.updateStatus(id, dto.status, dto.reason);
  }

  @Patch(':id/tier')
  async updateTier(
    @Param('id') id: string,
    @Body() dto: UpdateOrganizationTierDto,
  ) {
    return this.orgAdminService.updateTier(id, dto.planId);
  }

  @Patch(':id/approve')
  async approveSignup(@Param('id') id: string) {
    return this.orgAdminService.updateStatus(id, 'ACTIVE');
  }

  @Patch(':id/suspend')
  async suspend(@Param('id') id: string, @Body() dto: SuspendOrganizationDto) {
    return this.orgAdminService.updateStatus(id, 'SUSPENDED', dto.reason);
  }

  @Patch(':id/reactivate')
  async reactivate(@Param('id') id: string) {
    return this.orgAdminService.updateStatus(id, 'ACTIVE');
  }

  @Patch(':id/archive')
  async archive(@Param('id') id: string) {
    return this.orgAdminService.updateStatus(id, 'ARCHIVED');
  }

  @Patch(':id/request-deletion')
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
    @Body() dto: { modules: string[] },
  ) {
    return this.orgAdminService.updateModules(id, dto.modules);
  }

  @Patch(':id')
  @Put(':id')
  async updateOrganization(@Param('id') id: string, @Body() data: any) {
    return this.orgAdminService.updateOrganization(id, data);
  }

  @Delete(':id/hard-delete')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async hardDelete(
    @Param('id') id: string,
    @Body() dto: HardDeleteOrganizationDto,
  ) {
    // Controller will extract the dto.confirmationName.
    // However, I need to pass it to the service. Wait, I should look at the service signature.
    // The service probably only takes `id`. I will need to update the service to take confirmationName and validate it.
    return this.orgAdminService.hardDeleteOrganization(
      id,
      dto.confirmationName,
    );
  }
}
