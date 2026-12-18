import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  Controller,
  Param,
  Post,
  Body,
  Patch,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { SubscriptionAdminService } from '../services/subscription-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import {
  TrialApproveDto,
  TrialExtendDto,
  CancelSubscriptionDto,
  AdjustRenewalDto,
} from '../dto/subscription-admin.dto';

@Controller('system/subscriptions')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class SubscriptionAdminController {
  constructor(
    private readonly subscriptionAdminService: SubscriptionAdminService,
  ) {}

  @Post(':orgId/trial/approve')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async approveTrial(
    @Param('orgId') orgId: string,
    @Body() dto: TrialApproveDto,
  ) {
    return this.subscriptionAdminService.approveTrial(orgId, dto.endDate);
  }

  @Post(':orgId/trial/extend')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async extendTrial(
    @Param('orgId') orgId: string,
    @Body() dto: TrialExtendDto,
  ) {
    return this.subscriptionAdminService.extendTrial(
      orgId,
      dto.newEndDate,
      dto.reason,
    );
  }

  @Post(':orgId/cancel')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async cancelSubscription(
    @Param('orgId') orgId: string,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.subscriptionAdminService.cancelSubscription(orgId, dto.reason);
  }

  @Patch(':orgId/renewal')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async adjustRenewal(
    @Param('orgId') orgId: string,
    @Body() dto: AdjustRenewalDto,
  ) {
    return this.subscriptionAdminService.adjustRenewal(orgId, dto.newDate);
  }
}
