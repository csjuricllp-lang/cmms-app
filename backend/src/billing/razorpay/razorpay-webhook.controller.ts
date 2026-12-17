import {
  Controller,
  Post,
  Body,
  Headers,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { RazorpayService } from './razorpay.service';
import { BillingAdminService } from '../../super-admin/services/billing-admin.service';
import { SubscriptionAdminService } from '../../super-admin/services/subscription-admin.service';

@Controller('billing/webhook')
export class RazorpayWebhookController {
  constructor(
    private readonly razorpayService: RazorpayService,
    private readonly billingAdminService: BillingAdminService,
    private readonly subscriptionAdminService: SubscriptionAdminService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Headers('x-razorpay-signature') signature: string,
    @Body() rawBody: any,
  ) {
    if (!signature) {
      throw new BadRequestException('Missing Razorpay signature');
    }

    const isValid = this.razorpayService.verifySignature(
      JSON.stringify(rawBody),
      signature,
    );

    if (!isValid) {
      throw new BadRequestException('Invalid signature');
    }

    const event = rawBody.event;
    const payload = rawBody.payload;

    try {
      switch (event) {
        case 'subscription.charged':
          const successInvoiceId =
            payload?.payment?.entity?.notes?.internal_invoice_id;
          const providerPaymentId = payload?.payment?.entity?.id;
          if (successInvoiceId && providerPaymentId) {
            await this.billingAdminService.recordPaymentSuccess(
              successInvoiceId,
              providerPaymentId,
            );
          }
          break;

        case 'payment.failed':
          // Extract internal invoice ID from Razorpay notes
          const invoiceId =
            payload?.payment?.entity?.notes?.internal_invoice_id;
          if (invoiceId) {
            await this.billingAdminService.recordPaymentFailure(invoiceId);
          }
          break;

        case 'subscription.halted':
        case 'subscription.cancelled':
          const orgId = payload?.subscription?.entity?.notes?.internal_org_id;
          if (orgId) {
            await this.subscriptionAdminService.cancelSubscription(
              orgId,
              `Razorpay event: ${event}`,
            );
          }
          break;

        default:
          console.log(`Unhandled Razorpay event: ${event}`);
      }
    } catch (error) {
      console.error('Error handling webhook event', error);
      // We still return 200 to Razorpay so it doesn't endlessly retry if it's an internal mapped error
    }

    return { received: true };
  }
}
