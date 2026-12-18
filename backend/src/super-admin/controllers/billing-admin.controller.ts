import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { BillingAdminService } from '../services/billing-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SystemRole } from '@prisma/client';
import { RequireSystemRole } from '../../auth/decorators/require-system-role.decorator';
import { IssueCreditDto } from '../dto/billing.dto';

@Controller('system/billing')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class BillingAdminController {
  constructor(private readonly billingAdminService: BillingAdminService) {}

  @Get(':orgId/invoices')
  async getInvoices(@Param('orgId') orgId: string) {
    return this.billingAdminService.getInvoices(orgId);
  }

  @Get(':orgId/payments')
  async getPayments(@Param('orgId') orgId: string) {
    return this.billingAdminService.getPayments(orgId);
  }

  @Post('invoices/:id/credit')
  @RequireSystemRole(SystemRole.SUPER_ADMIN)
  async issueCredit(
    @Param('id') invoiceId: string,
    @Body() dto: IssueCreditDto,
  ) {
    return this.billingAdminService.issueCredit(invoiceId, dto.amount);
  }

  @Post('invoices/:id/fail')
  async recordPaymentFailure(@Param('id') invoiceId: string) {
    return this.billingAdminService.recordPaymentFailure(invoiceId);
  }
}
