import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
// @ts-ignore
import Razorpay from 'razorpay';

@Injectable()
export class RazorpayService {
  private razorpay: any;
  private webhookSecret: string;

  constructor(private configService: ConfigService) {
    const key_id = this.configService.get<string>('RAZORPAY_KEY_ID');
    const key_secret = this.configService.get<string>('RAZORPAY_KEY_SECRET');
    this.webhookSecret =
      this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET') || '';

    if (key_id && key_secret) {
      this.razorpay = new Razorpay({ key_id, key_secret });
    } else {
      console.warn(
        'Razorpay keys are missing. RazorpayService will throw errors on execution.',
      );
    }
  }

  async createCustomer(name: string, email: string, contact?: string) {
    if (!this.razorpay)
      throw new InternalServerErrorException('Razorpay not configured');
    try {
      const customer = await this.razorpay.customers.create({
        name,
        email,
        contact,
      });
      return customer;
    } catch (error: any) {
      throw new InternalServerErrorException(
        `Failed to create Razorpay customer: ${error.message}`,
      );
    }
  }

  async createSubscription(
    customerId: string,
    planId: string,
    totalCount: number = 12,
  ) {
    if (!this.razorpay)
      throw new InternalServerErrorException('Razorpay not configured');
    try {
      const subscription = await this.razorpay.subscriptions.create({
        plan_id: planId,
        customer_id: customerId,
        total_count: totalCount,
      });
      return subscription;
    } catch (error: any) {
      throw new InternalServerErrorException(
        `Failed to create Razorpay subscription: ${error.message}`,
      );
    }
  }

  verifySignature(body: string, signature: string): boolean {
    if (!this.webhookSecret) return false;

    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(body)
      .digest('hex');

    return expectedSignature === signature;
  }
}
