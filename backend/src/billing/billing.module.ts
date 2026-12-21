import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RazorpayService } from './razorpay/razorpay.service';
import { TenantBillingController } from './tenant-billing.controller';

/**
 * The company's own Billing page (plan, status, payments). The Razorpay
 * webhook stays unregistered until online payment is set up.
 */
@Module({
  imports: [ConfigModule],
  controllers: [TenantBillingController],
  providers: [RazorpayService],
})
export class BillingModule {}
