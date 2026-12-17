import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RazorpayService } from './razorpay.service';
import { RazorpayWebhookController } from './razorpay-webhook.controller';
import { TenantBillingController } from '../tenant-billing.controller';
import { SuperAdminModule } from '../../super-admin/super-admin.module';

@Module({
  imports: [ConfigModule, SuperAdminModule],
  controllers: [RazorpayWebhookController, TenantBillingController],
  providers: [RazorpayService],
  exports: [RazorpayService],
})
export class RazorpayModule {}
