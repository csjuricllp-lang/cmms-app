import {
  Controller,
  Get,
  Post,
  UseGuards,
  Req,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { PrismaService } from '../prisma/prisma.service';
import { RazorpayService } from './razorpay/razorpay.service';

@Controller('billing')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequireModule('settings')
export class TenantBillingController {
  constructor(
    private prisma: PrismaService,
    private razorpayService: RazorpayService,
  ) {}

  @Get('status')
  async getStatus(@Req() req: any) {
    const orgId = req.user.organizationId;
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        plan: true,
        status: true,
        subscriptionEndsAt: true,
      },
    });

    if (!org) throw new NotFoundException('Organization not found');

    const payments = await this.prisma.payment.findMany({
      where: { organizationId: orgId },
      orderBy: { date: 'desc' },
      take: 10,
    });

    return {
      plan: org.plan,
      status: org.status,
      subscriptionEndsAt: org.subscriptionEndsAt,
      recentPayments: payments,
    };
  }

  @Post('checkout')
  async createCheckout(@Req() req: any) {
    const orgId = req.user.organizationId;

    // In a real app, this would be a dynamic enterprise plan ID from config
    const RAZORPAY_ENTERPRISE_PLAN_ID =
      process.env.RAZORPAY_ENTERPRISE_PLAN_ID || 'plan_example_id';

    // 1. Get organization info to create customer if needed
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        members: {
          include: { user: true },
          take: 1, // get first admin
        },
      },
    });

    if (!org) throw new NotFoundException('Organization not found');

    const adminUser = org.members[0]?.user;

    try {
      // 2. Create customer on Razorpay
      const customer = await this.razorpayService.createCustomer(
        org.name,
        adminUser?.email || 'admin@example.com',
      );

      // 3. Create Subscription on Razorpay
      const subscription = await this.razorpayService.createSubscription(
        customer.id,
        RAZORPAY_ENTERPRISE_PLAN_ID,
      );

      // We associate the orgId with the subscription using Razorpay notes,
      // but Razorpay nodes aren't supported in all subscription creation wrappers directly.
      // Assuming RazorpayService handles this or we just return the ID for the frontend.

      return {
        subscriptionId: subscription.id,
        keyId: process.env.RAZORPAY_KEY_ID,
      };
    } catch (error: any) {
      throw new InternalServerErrorException(error.message);
    }
  }
}
