import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Delete,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { FeatureFlagsAdminService } from '../services/feature-flags-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import {
  UpdateFeatureFlagStatusDto,
  AddFeatureFlagOverrideDto,
} from '../dto/feature-flags.dto';

@Controller('system/feature-flags')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class FeatureFlagsAdminController {
  constructor(
    private readonly featureFlagsAdminService: FeatureFlagsAdminService,
  ) {}

  @Get()
  async getSystemFlags() {
    return this.featureFlagsAdminService.getSystemFlags();
  }

  @Post(':key/status')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async updateGlobalStatus(
    @Param('key') key: string,
    @Body() dto: UpdateFeatureFlagStatusDto,
  ) {
    return this.featureFlagsAdminService.updateGlobalStatus(key, dto.status);
  }

  @Get(':key/overrides')
  async getOverrides(@Param('key') key: string) {
    return this.featureFlagsAdminService.getOverrides(key);
  }

  @Post(':key/overrides')
  async addOverride(
    @Param('key') key: string,
    @Body() dto: AddFeatureFlagOverrideDto,
  ) {
    return this.featureFlagsAdminService.addOverride(key, dto.organizationId);
  }

  @Delete(':key/overrides/:orgId')
  async removeOverride(
    @Param('key') key: string,
    @Param('orgId') organizationId: string,
  ) {
    return this.featureFlagsAdminService.removeOverride(key, organizationId);
  }

  @Post('seed')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async seedDefaultFlags() {
    await this.featureFlagsAdminService.seedDefaultFlags();
    return { success: true };
  }
}
